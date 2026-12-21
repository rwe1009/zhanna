'use strict';
/* Загрузчик игры. Обычно грузит story.js. Если игрок ввёл код раннего доступа,
   расшифровывает early.dat и вместо story.js запускает закрытую версию.
   Шифр: AES-GCM, ключ из кода через PBKDF2. Без кода early.dat — набор нечитаемых байтов. */
const Early = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const LOOK = { 'А':'A','В':'B','Е':'E','К':'K','М':'M','Н':'H','Р':'P','С':'C','Т':'T','Х':'X' };   // русская раскладка
  const norm = c => String(c).toUpperCase().replace(/[АВЕКМНРСТХ]/g, m => LOOK[m]).replace(/[^A-Z0-9]/g, '');
  async function open(code) {
    if (!crypto?.subtle || norm(code).length < 6) return null;
    const res = await fetch('early.dat?' + Date.now(), { cache:'no-store' });
    if (!res.ok) return null;
    const d = await res.json();
    const base = await crypto.subtle.importKey('raw', enc.encode(norm(code)), 'PBKDF2', false, ['deriveKey']);
    const kek = await crypto.subtle.deriveKey({ name:'PBKDF2', salt:bytes(d.salt), iterations:d.iter, hash:'SHA-256' },
      base, { name:'AES-GCM', length:256 }, false, ['decrypt']);
    for (const p of d.payloads) {
      for (const k of p.keys) {
        try {
          const raw = await crypto.subtle.decrypt({ name:'AES-GCM', iv:bytes(k.iv) }, kek, bytes(k.wk));
          const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
          const text = await crypto.subtle.decrypt({ name:'AES-GCM', iv:bytes(p.data.iv) }, key, bytes(p.data.ct));
          return JSON.parse(dec.decode(text));
        } catch { /* не наш код — пробуем следующий */ }
      }
    }
    return null;
  }
  return { open, KEY:'zhanna-early-code' };
})();

(async () => {
  let story = null;
  const code = (() => { try { return localStorage.getItem(Early.KEY); } catch { return null; } })();
  if (code) {
    try { story = await Early.open(code); } catch {}
    if (!story) { try { localStorage.removeItem(Early.KEY); } catch {} }   // код отозван или устарел
  }
  window.BETA = !!story; window.EARLY_GAME = story ? story.game : null; if (story) story = story.story;
  const add = (src, text) => new Promise(done => {
    const s = document.createElement('script');
    if (text != null) { s.textContent = text; document.body.append(s); return done(); }
    s.src = src + '?v=17'; s.onload = s.onerror = () => done(); document.body.append(s);
  });
  await add('story.js', story);
  for (const f of ['voice.js', 'script.js', 'dev.js', 'changelog.js', 'access.js']) await add(f);
  if (story) await add('beta.js');
})();
