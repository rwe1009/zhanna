/* Панель разработчика: 10 нажатий на слова «Глава 1» в главном меню. */
'use strict';
const dev = { open:false, autoQte:false, tag:!!window.BETA };

(() => {
  // ——— Секретный вход ———
  let taps = 0, last = 0;
  $('#devTap').addEventListener('click', e => {
    e.stopPropagation();
    const now = performance.now();
    taps = now - last < 2000 ? taps + 1 : 1; last = now;
    if (taps >= 10) { taps = 0; unlock(); showDev(); }
  });
  function unlock() {
    dev.open = true;
    $('#devButton').hidden = false;
  }
  $('#devButton').addEventListener('click', e => { e.stopPropagation(); e.currentTarget.blur(); showDev(); });

  // ——— Все возможные переходы из шага ———
  function edges(i) {
    const n = STORY[i], to = (label, flags = []) => [indexOf(label), flags];
    if (n.choice) return n.options.map(o => to(o[1], [o[2], o[3]].filter(Boolean)));
    if (n.keypad) return [to(n.keypad.ok), to(n.keypad.fail), to(n.keypad.leave)].filter(e => e[0] >= 0);
    if (n.c4) return [to(n.c4.ok, [n.c4.flag].filter(Boolean)), to(n.c4.fail), to(n.c4.draw)].filter(e => e[0] >= 0);
    if (n.spot) return [to('desk_open'), to('corridor')];
    if (n.pick) return [to('r_light', ['light', 'took']), to('r_paper', ['paper', 'took']), to('r_drive', ['drive', 'took']),
                        to('corridor'), to('refuse')];
    if (n.jump || n.goto) return [to(n.goto)];
    return i + 1 < STORY.length ? [[i + 1, []]] : [];
  }
  // Восстанавливаем картинку, музыку и предметы так, будто игрок дошёл сюда сам
  function stateAt(target) {
    const from = new Map([[0, null]]), queue = [0];
    while (queue.length) {
      const i = queue.shift();
      if (i === target) break;
      for (const [j, got] of edges(i)) if (j >= 0 && !from.has(j)) { from.set(j, { i, got }); queue.push(j); }
    }
    const path = [];
    for (let i = target; i !== undefined; i = from.get(i)?.i) path.unshift({ i, got:from.get(i)?.got || [] });
    const st = { ...BASE }, got = {};
    for (const step of path) {
      const n = STORY[step.i];
      step.got.forEach(f => got[f] = true);
      if (n.setFlag) got[n.setFlag] = true;
      if (n.bg && n.bg !== st.bg) { st.at = null; st.cam = 'drift'; }
      for (const p in BASE) if (n[p] !== undefined) st[p] = n[p];
    }
    const need = STORY[target].if;
    if (need) { if (need[0] === '!') delete got[need.slice(1)]; else got[need] = true; }
    return { st, got };
  }
  function jumpTo(target) {
    const { st, got } = stateAt(target);
    closeModal(); enterGame();
    history = []; choicesMade = []; memories = []; lockUntil = 0;
    $('#game').classList.remove('locked');
    render(target, { restore:{ st, flags:got } });
  }

  // ——— Названия сцен для полной истории ———
  const SCENES2 = [
    ['Бета: что было в главе 1', n => n.label === 's0'], ['Сцена 1. Дверь', n => n.label === 's1'], ['Сцена 2. Деканат и осмотр', n => n.label === 's2'],
    ['Сцена 3. Комната охраны', n => n.label === 's3'], ['Сцена 4. Привал и воспоминания', n => n.label === 's4'],
    ['Сцена 5. Двор и Артём Фуст', n => n.label === 's5'], ['Сцена 6. «Магнолия»', n => n.label === 's6'],
    ['Сцена 7. Подсобка', n => n.label === 's7'], ['Сцена 8. «Океания»', n => n.label === 's8'], ['Сцена 9. Финал', n => n.label === 's9']
  ];
  const SCENES = window.CH2 ? SCENES2 : [
    ['Пролог: пролёт камеры', n => true],
    ['Пчёлки', n => n.bg === 'bees'],
    ['Лиза спит', n => n.t === 'Жанна поворачивается к Лизе. Лиза спит.'],
    ['Презентация', n => n.bg === 'pres1'],
    ['Roblox', n => n.bg === 'cg_top'],
    ['Преподаватель', n => !!n.variants],
    ['Колбаса', n => n.bg === 'cg_bag'],
    ['Пакет открыт', n => n.fx === 'poison'],
    ['Артемий в противогазе', n => n.fx === 'dizzy'],
    ['Пробуждение', n => n.sfx === 'fly'],
    ['Статуя', n => n.bg === 'statue'],
    ['Парта Артемия', n => !!n.spot || (n.t || '').startsWith('Перед выходом')],
    ['Коридор', n => n.label === 'corridor'],
    ['Другая сторона', n => n.label === 'other'],
    ['Шорох: идём на шум', n => n.label === 'to_noise'],
    ['Встреча с Лизой', n => n.label === 'peek'],
    ['Воспоминание Лизы', n => n.mood === 'memory'],
    ['Двор', n => n.bg === 'courtyard'],
    ['Финал: дверь', n => n.mood === 'toxic' && n.bg === 'stairs']
  ];
  function lines() {
    const out = []; let next = 0;
    STORY.forEach((n, i) => {
      const found = SCENES.findIndex((s, k) => k >= next && k < next + 3 && s[1](n));
      if (found >= 0) { out.push({ scene:SCENES[found][0] }); next = found + 1; }
      let who = n.w ? NAMES[n.w][0] : '', text = n.t, color = n.w ? NAMES[n.w][1] : '';
      if (n.intro) who = 'Знакомство: ' + n.intro.name;
      if (n.choice) { who = 'ВЫБОР'; text = `${n.choice} (${n.options.map(o => o[0]).join(' / ')})`; color = '#ffc861'; }
      if (n.spot || n.pick || n.beam) { who = 'ДЕЙСТВИЕ'; text = n.spot || n.pick || n.beam; color = '#ffc861'; }
      if (n.qte) text += `  [быстрое действие: ${n.qte.text}]`;
      if (text) out.push({ i, who, text, color });
    });
    return out;
  }

  function button(parent, label, action, cls = 'big') {
    const b = document.createElement('button');
    b.className = cls; b.textContent = label;
    b.onclick = e => { e.stopPropagation(); action(b); };
    parent.append(b);
    return b;
  }

  function showStory() {
    const body = openModal('Полная история: нажмите на фразу');
    button(body, '← Назад в панель', showDev, 'devBack');
    const search = document.createElement('input');
    search.type = 'search'; search.placeholder = 'Поиск по словам или имени';
    body.append(search);
    const list = document.createElement('div'); list.className = 'devList'; body.append(list);
    for (const row of lines()) {
      if (row.scene) { const h = document.createElement('h4'); h.textContent = row.scene; list.append(h); continue; }
      const b = button(list, '', () => jumpTo(row.i), 'devLine');
      const who = document.createElement('b'); who.textContent = `${row.i + 1}. ${row.who}`; who.style.color = row.color;
      b.append(who, row.text);
    }
    search.oninput = () => {
      const q = search.value.trim().toLowerCase();
      for (const el of list.children) el.hidden = !!q && (el.tagName === 'H4' || !el.textContent.toLowerCase().includes(q));
    };
  }

  function check(body, label, value, change) {
    const row = document.createElement('label'); row.className = 'row';
    const name = document.createElement('span'); name.textContent = label;
    const input = document.createElement('input'); input.type = 'checkbox'; input.checked = value;
    input.onchange = () => change(input.checked);
    row.append(name, input); body.append(row);
  }
  function refreshTag() {
    const title = typeof BGTEXT !== 'undefined' && BGTEXT[cur.bg] ? ' · ' + BGTEXT[cur.bg].split(/[:,.]/)[0] : '';
    $('#devTag').textContent = dev.tag && playing ? `№ ${idx + 1} · фон ${cur.bg}${title}` : '';
  }
  setInterval(refreshTag, 300);

  function showDev() {
    const body = openModal('Меню разработчика');
    button(body, 'Полная история и переход к моменту', showStory);
    if (playing) button(body, 'Перейти к следующему выбору', () => {
      let i = idx, steps = 0;
      do i = nextIndex(i); while (i < STORY.length && !interactive(STORY[i]) && ++steps < STORY.length);
      if (i < STORY.length) jumpTo(i); else toast('Дальше выборов нет');
    });
    check(body, 'Быстрые действия проходятся сами', dev.autoQte, v => dev.autoQte = v);
    check(body, 'Показывать номер реплики', dev.tag, v => { dev.tag = v; refreshTag(); });
    if (playing && !window.CH2) {
      const h = document.createElement('h4'); h.textContent = 'Предметы'; body.append(h);
      for (const [key, name] of Object.entries(ITEMS)) check(body, name, !!flags[key], v => { flags[key] = v; showBag(); });
    }
    const h = document.createElement('h4'); h.textContent = 'Проверка'; body.append(h);
    button(body, 'Показать скример', () => {
      closeModal(); enterGameIfMenu();
      setScare('guard'); sfx('scream');
      setTimeout(() => setScare(cur.scare), 1800);
    });
    button(body, 'Показать рекламу QuiniTOP', () => { closeModal(); toMenu(); stopAnomaly(); anomaly(); });
    button(body, 'Сбросить весь прогресс и сохранения', b => {
      if (b.dataset.sure) {
        for (const k of ['auto', 'slots', 'art', 'dictator']) try { localStorage.removeItem(KEY + k); } catch {}
        closeModal(); setArt('play'); toMenu(); toast('Прогресс сброшен');
      } else { b.dataset.sure = 1; b.textContent = 'Точно сбросить? Нажмите ещё раз'; }
    });
  }
  if (window.BETA) $('#devButton').hidden = false;      // в бете меню разработчика открыто сразу
  // скример рисуется на игровом экране: из меню сначала открываем сцену
  function enterGameIfMenu() { if (!playing) jumpTo(0); }
})();
