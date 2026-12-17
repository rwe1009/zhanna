'use strict';
/* Режим раннего доступа. Подключается только на закрытой странице beta-*.html.
   Тестер оставляет правки к репликам и картинкам; они копятся в его браузере
   и уходят владельцу кнопкой «Отправить» (меню «Поделиться» или копирование). */
const BETA_KEY = 'zhanna-beta-notes';
const NOTE_TYPES = [
  ['change', 'Изменить реплику', 'Как должна звучать реплика?'],
  ['delete', 'Удалить реплику', 'Почему её лучше убрать? (необязательно)'],
  ['add', 'Добавить реплику после этой', 'Кто говорит и что? Например: «Лёша: …»'],
  ['image', 'Картинка', 'Что не нравится в картинке или что на ней должно быть?'],
  ['other', 'Другой комментарий', 'Любой комментарий к этому месту']
];
const betaData = () => {
  try { const d = JSON.parse(localStorage.getItem(BETA_KEY)); if (d && Array.isArray(d.notes)) return d; } catch {}
  return { name:'', notes:[] };
};
const betaSave = d => { try { localStorage.setItem(BETA_KEY, JSON.stringify(d)); } catch {} };

// где сейчас игрок: номер реплики, кто говорит, что на экране
function betaContext() {
  if (!playing) return null;
  const n = STORY[idx] || {};
  const who = n.w && NAMES[n.w] ? NAMES[n.w][0] : '';
  const text = (typeof full === 'string' && full) || n.t || n.choice || n.pick || n.spot || n.beam || '';
  return { line:idx + 1, who, text:text.slice(0, 220), bg:cur.bg || '', st:window.CH2 ? betaScalesLine() : '' };
}

function betaReport(d) {
  const lines = ['Правки к игре «Жанна: Последняя колбаса» (ранняя версия)'];
  lines.push('От: ' + (d.name || 'без имени'), 'Дата: ' + new Date().toLocaleString('ru-RU'), '');
  d.notes.forEach((n, k) => {
    const type = NOTE_TYPES.find(t => t[0] === n.type)?.[1] || 'Комментарий';
    lines.push(`${k + 1}) [${type}]` + (n.line ? ` реплика №${n.line}${n.who ? ' · ' + n.who : ''}` : ' (общее)'));
    if (n.text0) lines.push(`   Сейчас: «${n.text0}»`);
    if (n.bg) lines.push(`   Фон: ${n.bg}`);
    if (n.st) lines.push(`   Шкалы: ${n.st}`);
    lines.push(`   → ${n.text || '(без текста)'}`, '');
  });
  return lines.join('\n');
}

async function betaSend(d) {
  const text = betaReport(d);
  if (navigator.share) {
    try { await navigator.share({ title:'Правки к игре «Жанна»', text }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  betaCopy(text);
}
function betaCopy(text) {
  const done = () => toast('Скопировано — вставьте в сообщение');
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => betaDownload(text));
  else betaDownload(text);
}
function betaDownload(text) {   // запасной путь: сохраняем файл
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type:'text/plain;charset=utf-8' }));
  a.download = 'zhanna-pravki.txt'; document.body.append(a); a.click(); a.remove();
  toast('Файл с правками сохранён');
}

function openNotes() {
  const d = betaData();
  const b = openModal('Правки к игре');
  const ctx = betaContext();
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  // 1. новая правка
  b.append(mk('h4', '', ctx ? `Сейчас: реплика №${ctx.line}` : 'Общий комментарий'));
  if (ctx) {
    const q = mk('p', 'line');
    q.append(mk('b', '', ctx.who || 'Рассказчик'), ctx.text || '…'); b.append(q);
  }
  const sel = mk('select');
  for (const t of NOTE_TYPES) if (ctx || t[0] === 'other') sel.add(new Option(t[1], t[0]));
  sel.setAttribute('aria-label', 'Тип правки');
  const area = mk('textarea'); area.rows = 4; area.maxLength = 1500;
  const hint = () => { area.placeholder = NOTE_TYPES.find(t => t[0] === sel.value)[2]; };
  sel.onchange = hint; hint();
  const add = mk('button', 'big', 'Добавить правку');
  add.onclick = () => {
    const text = area.value.trim();
    if (!text && sel.value !== 'delete') return toast('Напишите, что поправить');
    d.notes.push({ type:sel.value, line:ctx?.line || 0, who:ctx?.who || '', text0:ctx?.text || '', bg:sel.value === 'image' ? ctx?.bg : '', st:ctx?.st || '', text });
    betaSave(d); toast('Правка сохранена'); openNotes();
  };
  b.append(sel, area, add);

  // 2. список накопленных
  b.append(mk('h4', '', `Мои правки: ${d.notes.length}`));
  d.notes.forEach((n, k) => {
    const row = mk('div', 'noteRow');
    const type = NOTE_TYPES.find(t => t[0] === n.type)?.[1] || 'Комментарий';
    const body = mk('p', 'line');
    body.append(mk('b', '', `${k + 1}. ${type}${n.line ? ' · реплика №' + n.line : ''}`), n.text || '(без текста)');
    const del = mk('button', '', 'Удалить'); del.onclick = () => { d.notes.splice(k, 1); betaSave(d); openNotes(); };
    row.append(body, del); b.append(row);
  });

  // 3. отправка
  if (d.notes.length) {
    b.append(mk('h4', '', 'Отправить'));
    const name = mk('input'); name.type = 'text'; name.placeholder = 'Ваше имя'; name.value = d.name; name.maxLength = 40;
    name.oninput = () => { d.name = name.value; betaSave(d); };
    const send = mk('button', 'big', 'Отправить правки');
    send.onclick = () => betaSend(d);
    const copy = mk('button', 'big', 'Скопировать текст');
    copy.onclick = () => betaCopy(betaReport(d));
    const clear = mk('button', 'big', 'Очистить всё');
    clear.onclick = () => { if (confirm('Удалить все правки?')) { d.notes = []; betaSave(d); openNotes(); } };
    b.append(name, send, copy, clear);
  }
}

// кнопки: в панели игры и в главном меню
ACTIONS.note = openNotes;
const betaBtn = document.createElement('button'); betaBtn.dataset.act = 'note'; betaBtn.textContent = 'Правка';
$('#bar').insertBefore(betaBtn, $('#devButton'));
const betaMenu = document.createElement('button'); betaMenu.dataset.act = 'note'; betaMenu.textContent = 'Мои правки';
$('.menuBox').append(betaMenu);
document.querySelector('.kicker').firstChild.textContent = 'Ранняя версия · для тестеров · ';

// мини-игра «Побег с колбасой»: лежит зашифрованной в early.dat, запускается в рамке поверх новеллы
function openGame() {
  if (!window.EARLY_GAME) return;
  stopAuto?.(); hush?.();
  const f = document.createElement('iframe');
  f.srcdoc = window.EARLY_GAME; f.allow = 'fullscreen; autoplay';
  f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:200;background:#000';
  const off = e => { if (e.data && e.data.kolbasa === 'exit') { f.remove(); removeEventListener('message', off); } };
  addEventListener('message', off); document.body.append(f);
}
ACTIONS.game = openGame;
const gameBtn = document.createElement('button'); gameBtn.dataset.act = 'game'; gameBtn.textContent = 'Мини-игра';
$('.menuBox').append(gameBtn);


// ═══════ Бета главы 2: подпись вместо фона, скрытое, пропуск быстрых действий ═══════
const SCALES = [
  ['min', 'Минут потрачено на 1 этаже (из 5)', 'Охрана отнимает 2, остальные места по 1. Считается только если игрок свистнул. На 5 приходит орда'],
  ['noise', 'Шум', 'Растёт от грохота, хруста стекла, мотора. Много шума: заражённые подходят ближе'],
  ['fear', 'Страх группы', 'Растёт, когда игрок выбирает замереть или не вмешиваться'],
  ['trustS', 'Доверие Шамиля', 'Растёт, если Лёша слушает Шамиля'],
  ['bondA', 'Связь с Артёмом', 'Растёт от общих выборов в «Магнолии»']
];
const BETA_FLAGS = [['whistle', 'Свисток взят'], ['blew', 'Свистнули'], ['code_ok', 'Код 2711 введён'], ['cables', 'Провода Ченцова'],
  ['bandages', 'Бинты'], ['meds', 'Просроченные лекарства взяты'], ['gear', 'Спортинвентарь'], ['vape', 'Вейп найден'],
  ['wounded', 'Шамиль ранен'], ['bandaged', 'Рана перевязана вовремя'], ['journal', 'Журнал Яны Ветальевны'], ['mop', 'Глава 1: швабра взята'], ['hit', 'Глава 1: Лёша задел Лизу']];
const betaEnding = () => flags.wounded && !flags.bandaged ? 'Версия 2 (Шамиль умирает)' : 'Версия 1 (все живы, костёр, стук колёс)';
function betaScalesLine() {
  return SCALES.map(([k, name]) => `${name} ${flags[k] || 0}`).join(', ') + '; финал ' + betaEnding();
}

if (window.CH2) {
  document.documentElement.classList.add('beta');
  document.querySelector('.kicker').firstChild.textContent = 'Ранняя версия · для тестеров · ';
  $('#devTap').textContent = 'Глава 2';
  document.querySelector('#end .kicker').textContent = 'Конец второй главы';

  // подпись вместо фона: чёрный экран и текст, каким будет фон
  const cap = document.createElement('div'); cap.id = 'bgcap'; cap.hidden = true;
  $('#bgs').after(cap);
  // панель скрытых шкал
  const hud = document.createElement('div'); hud.id = 'hud'; $('#game').append(hud);
  let hudOn = true;
  try { hudOn = localStorage.getItem('zhanna-beta-hud') !== '0'; } catch {}
  const refresh = () => {
    const bg = typeof BGTEXT !== 'undefined' ? BGTEXT[cur.bg] : '';
    cap.hidden = !playing || !bg || cur.bg === 'black' || !!STORY[idx]?.intro || (typeof CH2IMG !== 'undefined' && CH2IMG.includes(cur.bg));
    if (!cap.hidden) { cap.innerHTML = ''; const s = document.createElement('small'); s.textContent = 'ФОН ' + cur.bg.toUpperCase(); cap.append(s, bg); }
    hud.hidden = !playing || !hudOn || !!STORY[idx]?.intro;
    if (!hud.hidden) {
      hud.innerHTML = '';
      const t = document.createElement('b'); t.textContent = 'СКРЫТОЕ (видно только в бете)'; hud.append(t);
      hud.append('\n' + SCALES.map(([k, name]) => `${name}: ${flags[k] || 0}`).join('\n'));
      const items = BETA_FLAGS.filter(([k]) => flags[k]).map(([, n]) => n);
      hud.append('\nФинал сейчас: ' + betaEnding() + '\nФлаги: ' + (items.join(', ') || 'нет'));
    }
  };
  setInterval(refresh, 250);
  // подгружаем картинки главы 2 заранее, чтобы кадры не мигали
  if (typeof CH2IMG !== 'undefined') setTimeout(() => CH2IMG.forEach((k, i) => setTimeout(() => { new Image().src = `assets/c2/${k}.jpg`; }, i * 150)), 2500);

  // всплывающая подсказка, когда выбор тихо меняет шкалы
  window.onScale = add => {
    const names = Object.fromEntries(SCALES.map(([k, n]) => [k, n]));
    const text = Object.entries(add).filter(([k]) => names[k]).map(([k, v]) => `${names[k]} ${v > 0 ? '+' : ''}${v}`).join(' · ');
    if (text) setTimeout(() => toast('Скрыто: ' + text), 60);
  };

  // пропуск быстрых действий: «успех» или «провал», чтобы проверить обе ветки
  const skips = document.createElement('div'); skips.className = 'skips';
  for (const [label, ok] of [['Пропустить: успех', true], ['Пропустить: провал', false]]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'skip'; b.textContent = label;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (qte) endQte(ok); });
    skips.append(b);
  }
  $('#qte').append(skips);

  // окно «Скрытое»: шкалы и флаги, которые можно поменять руками
  function openHidden() {
    const b = openModal('Скрытое: шкалы и флаги');
    const mkEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const head = mkEl('p', 'line', 'Финал сейчас: ' + betaEnding() + '. Версия 2, если Шамиль ранен и рана не перевязана вовремя.'); b.append(head);
    const hudBtn = mkEl('button', 'big', hudOn ? 'Спрятать панель на экране' : 'Показать панель на экране');
    hudBtn.onclick = () => { hudOn = !hudOn; try { localStorage.setItem('zhanna-beta-hud', hudOn ? '1' : '0'); } catch {} openHidden(); };
    b.append(hudBtn);
    b.append(mkEl('h4', '', 'Шкалы'));
    for (const [k, name, note] of SCALES) {
      const row = mkEl('div', 'scaleRow'); const label = mkEl('span', '', `${name}: ${flags[k] || 0}`);
      const minus = mkEl('button', '', '−'), plus = mkEl('button', '', '+');
      minus.onclick = () => { flags[k] = (flags[k] || 0) - 1; autosave(); openHidden(); };
      plus.onclick = () => { flags[k] = (flags[k] || 0) + 1; autosave(); openHidden(); };
      row.append(label, minus, plus); b.append(row);
      b.append(mkEl('p', 'line', note));
    }
    b.append(mkEl('h4', '', 'Предметы и флаги'));
    for (const [k, name] of BETA_FLAGS) {
      const row = mkEl('label', 'row'); const cb = mkEl('input'); cb.type = 'checkbox'; cb.checked = !!flags[k];
      cb.onchange = () => { if (cb.checked) flags[k] = true; else delete flags[k]; autosave(); openHidden(); };
      row.append(mkEl('span', '', name), cb); b.append(row);
    }
  }
  ACTIONS.hidden = openHidden;
  const hideBtn = document.createElement('button'); hideBtn.dataset.act = 'hidden'; hideBtn.textContent = 'Скрытое';
  $('#bar').insertBefore(hideBtn, $('#devButton'));

  // конец главы: показываем и скрытые шкалы
  const origEnding = ending;
  ending = function () {
    origEnding();
    const d = document.createElement('div'); const h = document.createElement('h5'); h.textContent = 'Скрытое (бета)'; d.append(h);
    for (const line of [...SCALES.map(([k, n]) => `${n}: ${flags[k] || 0}`), 'Финал: ' + betaEnding()]) { const p = document.createElement('p'); p.textContent = line; d.append(p); }
    $('#recap').append(d);
  };
}
