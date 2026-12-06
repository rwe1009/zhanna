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
  return { line:idx + 1, who, text:text.slice(0, 220), bg:cur.bg || '' };
}

function betaReport(d) {
  const lines = ['Правки к игре «Жанна: Последняя колбаса» (ранняя версия)'];
  lines.push('От: ' + (d.name || 'без имени'), 'Дата: ' + new Date().toLocaleString('ru-RU'), '');
  d.notes.forEach((n, k) => {
    const type = NOTE_TYPES.find(t => t[0] === n.type)?.[1] || 'Комментарий';
    lines.push(`${k + 1}) [${type}]` + (n.line ? ` реплика №${n.line}${n.who ? ' · ' + n.who : ''}` : ' (общее)'));
    if (n.text0) lines.push(`   Сейчас: «${n.text0}»`);
    if (n.bg) lines.push(`   Фон: ${n.bg}`);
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
    d.notes.push({ type:sel.value, line:ctx?.line || 0, who:ctx?.who || '', text0:ctx?.text || '', bg:sel.value === 'image' ? ctx?.bg : '', text });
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
