'use strict';
const $ = s => document.querySelector(s);
const KEY = window.BETA ? (window.CH2 ? 'zhanna-beta2-v1' : 'zhanna-beta-v1') : 'zhanna-novel-v3';
const POS = { left:{1:500,2:500,3:370,4:330}, center:{1:960,2:960,3:960}, right:{1:1420,2:1420,3:1550,4:1590}, ml:{4:770}, mr:{4:1150} };
const ITEMS = { light:'Фонарик', paper:'Листок', drive:'Флешка', mop:'Швабра' };

// ——— Хранилище (если браузер запретит LocalStorage, игра всё равно работает) ———
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; } }
};
const settings = Object.assign({ music:.55, sfx:.85, speed:45, voice:true, voiceVol:1, voiceRate:1, voices:{}, lamps:true, scares:true, timed:true, swear:false, ui:'auto' }, store.get('settings', {}));
const saveSettings = () => store.set('settings', settings);

let idx = 0, playing = false, typing = null, full = '', auto = false, speaking = false, warned = false;
let history = [], choicesMade = [], memories = [], flags = {}, cur = {};
let cardTimer = 0, autoTimer = 0, holdTimer = 0, timed = null, qte = null;

const BASE = { bg:'pan_wide', pan:null, cam:'drift', at:null, mood:'warm', show:[], music:'warm', amb:'birds', lamps:false, desk:false, graffiti:false, lit:false, box:false, formulas:false, slide:null, scare:null, breach:false };
const indexOf = label => STORY.findIndex(x => x.label === label);
// условие: флаг, !флаг, шкала>=3, a&&b, a||b (&& сильнее ||)
const test1 = c => {
  const m = /^(\w+)(>=|<=|>|<)(-?\d+)$/.exec(c);
  if (m) { const v = flags[m[1]] || 0, x = +m[3]; return m[2] === '>=' ? v >= x : m[2] === '<=' ? v <= x : m[2] === '>' ? v > x : v < x; }
  return c[0] === '!' ? !flags[c.slice(1)] : !!flags[c];
};
const test = c => c.split('||').some(p => p.split('&&').every(test1));
const interactive = n => !!(n.choice || n.spot || n.pick || n.beam || n.keypad || n.c4);
const modalOpen = () => !$('#modal').classList.contains('hidden');
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ═══════ Звук ═══════
let duckTo = .35;                                                     // под Лизой фон тише обычного
const musicLevel = () => settings.music * (speaking ? duckTo : 1);        // музыка приглушается под голос
const AMB = { birds:.28, moan:.55, heart:.8, wind:.45 };
const audio = { music:null, amb:null, name:null, ambName:null };
const live = new Set();
function fade(a, to, done) {
  clearInterval(a.fader);
  const from = a.volume; let k = 0;
  a.fader = setInterval(() => {
    k = Math.min(1, k + .05);
    a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k === 1) { clearInterval(a.fader); done && done(); }
  }, 60);
}
function loop(slot, key, name, file, vol) {
  if (audio[key] === name) return;
  audio[key] = name;
  const old = audio[slot];
  if (old) fade(old, 0, () => old.pause());
  audio[slot] = null;
  if (!name) return;
  const a = new Audio(asset(file)); a.loop = true; a.volume = 0;
  a.play().catch(() => {});
  audio[slot] = a; fade(a, Math.min(1, vol));
}
const music = n => loop('music', 'name', n, `assets/music/${n}.mp3`, musicLevel());
const ambLevel = n => settings.sfx * (AMB[n] ?? .4) * (speaking ? duckTo : 1);   // фон тоже уступает голосу
const ambient = n => loop('amb', 'ambName', n, `assets/sounds/${n}.mp3`, ambLevel(n));
function sfx(n, vol = 1) {
  const a = new Audio(asset(`assets/sounds/${n}.mp3`)); a.volume = Math.min(1, settings.sfx * vol);
  live.add(a); a.onended = () => live.delete(a);
  a.play().catch(() => live.delete(a));
}
function silence() { live.forEach(a => a.pause()); live.clear(); }
// Резкая тишина перед испугом: всё обрывается сразу, без затухания
function hardStop() {
  silence();
  for (const slot of ['music', 'amb']) {
    const a = audio[slot];
    if (a) { clearInterval(a.fader); a.pause(); audio[slot] = null; }
  }
  audio.name = audio.ambName = null;
}
// Редкие далёкие удары поверх мрачной музыки
(function distant() {
  setTimeout(() => {
    if (playing && cur.music === 'dark' && !cur.scare && !modalOpen() && !document.hidden) sfx(Math.random() < .7 ? 'impact' : 'knock', .28);
    distant();
  }, 11000 + Math.random() * 14000);
})();

// ═══════ Озвучка ═══════
function duck(on) {
  if (speaking === on) return;
  speaking = on;
  if (audio.music) fade(audio.music, musicLevel());
  if (audio.amb) fade(audio.amb, Math.min(1, ambLevel(audio.ambName)));
}
let record = null;   // своя запись реплики из assets/voice/
function hush() {
  if (record) { record.onended = record.onerror = null; record.pause(); record = null; }
  Voice.stop(); duck(false);
}
// Ищем файл с номером реплики; если записи нет, читает голос браузера
function playRecord(i, fallback, types = ['m4a', 'mp3', 'wav']) {
  if (!types.length) return fallback();
  const a = new Audio(`assets/voice/${i}.${types[0]}`);
  record = a; a.volume = settings.voiceVol;
  const next = () => { if (record !== a) return; a.onerror = null; record = null; playRecord(i, fallback, types.slice(1)); };
  a.onerror = next;
  a.onended = () => { if (record !== a) return; record = null; voiceDone(); };
  a.play().catch(next);
}
function voiceDone() {
  duck(false);
  if (auto && !typing && !qte) { clearTimeout(autoTimer); autoTimer = setTimeout(advance, 600); }
}
function say(n) {
  hush();
  if (!settings.voice || !n.t) return;
  duckTo = n.w === 'liza' ? .12 : .35;
  duck(true);
  if (!HAS_RECORDS || n.censored || window.CH2) return speakLine(n);
  playRecord(String(idx + 1).padStart(3, '0') + (n.variant ? 'abc'[n.variant] : ''), () => speakLine(n));
}
function speakLine(n) {
  if (!Voice.supported) return voiceDone();
  if (!warned && !Voice.list().length) { warned = true; toast('Русский голос не найден — см. «Настройки»'); }
  const role = n.w === 'think' ? 'alexey' : n.w === 'stranger' ? 'artem' : n.w || 'narrator';
  Voice.speak(n.say || n.t, role, n.tone || (n.w === 'think' ? 'think' : null),
    { volume:settings.voiceVol, rate:settings.voiceRate, chosen:settings.voices[role] }, voiceDone);
}

// ═══════ Камера ═══════
// [начало, конец, секунды]; значение — [масштаб, сдвиг x %, сдвиг y %, поворот °]
const CAMS = {
  still:[[1.02],[1.02], 1], drift:[[1.03,.6],[1.09,-.8], 16], push:[[1.02],[1.16], 11], pull:[[1.22],[1.02], 8],
  pan:[[1.18,6],[1.18,-6], 18], left:[[1.12,-3],[1.12,3], 9], right:[[1.12,3],[1.12,-3], 9],
  down:[[1.22,0,7],[1.22,0,-7], 5], tilt:[[1.45,0,-9],[1.45,0,9], 9], face:[[1.34],[1.5], 8],
  crash:[[1.02],[1.45], 1.6], statue:[[1],[1.28], 12], fly:[[1.8,0,-14,-3],[1.04], 3], dutch:[[1.16,0,0,-3],[1.2,0,0,2.4], 9],
  handheld:[[1.1],[1.1], 3], shake:[[1.12],[1.12], .6], dizzy:[[1.14,0,0,-2],[1.2,0,0,2], 3]
};
const css = ([s, x = 0, y = 0, r = 0]) => `translate(${x}%,${y}%) rotate(${r}deg) scale(${s})`;
function camera(el, name, at) {
  const [a, b, sec] = CAMS[name] || CAMS.drift;
  el.getAnimations().forEach(x => x.cancel());
  el.style.transformOrigin = at ? `${at[0]}% ${at[1]}%` : '50% 50%';
  if (calmMotion.matches) { el.style.transform = css(b); return; }
  el.style.transform = css(b);
  if (name === 'handheld' || name === 'shake') {
    const k = name === 'shake' ? 1.3 : .45;
    el.animate([0, 1, 2, 3, 4, 0].map(i => ({ transform:`translate(${[0,k,-k*.7,k*.5,-k,0][i]}%,${[0,-k*.6,k*.4,k*.8,-k*.3,0][i]}%) scale(${a[0]})` })),
      { duration:sec * 1000, iterations:name === 'shake' ? 1 : Infinity });
  } else if (name === 'dizzy') {
    el.animate([{ transform:css(a), filter:'blur(1px)' }, { transform:css(b), filter:'blur(7px)' }], { duration:sec * 1000, iterations:Infinity, direction:'alternate', easing:'ease-in-out' });
  } else {
    el.animate([{ transform:css(a), filter:name === 'fly' ? 'blur(6px)' : 'none' }, { transform:css(b), filter:'none' }],
      { duration:sec * 1000, easing:name === 'crash' || name === 'fly' ? 'cubic-bezier(.1,.85,.2,1)' : 'cubic-bezier(.3,.1,.3,1)', fill:'backwards' });
  }
}
// Пролёт по широкому кадру: точка [x, y] в пикселях картинки 1584×672 и увеличение
let lastPan = [792, 336, .754];
function panTransform([fx, fy, z]) {
  const w = 2546 * z, h = 1080 * z;
  const place = (f, size, view) => size <= view ? (view - size) / 2 : Math.min(0, Math.max(view - size, view / 2 - f * size));
  return `translate(${place(fx / 1584, w, 1920)}px,${place(fy / 672, h, 1080)}px) scale(${z})`;
}
// на широких экранах по бокам сцены — размытая копия кадра
// адрес фона: в закрытой главе 2 свои картинки (assets/c2), для остальных ключей остаётся подпись на чёрном
function bgUrl(name) {
  if (!name || name === 'black' || window.NOBG) return '';
  if (window.CH2) return typeof CH2IMG !== 'undefined' && CH2IMG.includes(name) ? `assets/c2/${name}.jpg` : '';
  return `assets/backgrounds/${name}.jpg`;
}
function setFill(name) {
  const u = bgUrl(name);
  $('#fill').style.backgroundImage = u ? `url(${u})` : 'none';
}
let bgBase = '', bgCount = 0, bgShown = '';
function pickBg(restore) {                       // глава 2: другие ракурсы того же места
  if (cur.bg !== bgBase) { bgBase = cur.bg; bgCount = 0; } else bgCount++;
  const list = window.CH2 && !restore && typeof BGVAR !== 'undefined' && BGVAR[bgBase];
  bgShown = list ? [bgBase, ...list][Math.floor(bgCount / 4) % (list.length + 1)] : bgBase;
}
function showItem(n) {
  let el = $('#itemPop');
  if (!el) { el = document.createElement('img'); el.id = 'itemPop'; el.alt = ''; $('#stage').append(el); }
  const u = window.CH2 && n.item && bgUrl(n.item);
  if (u) { el.src = u; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
  else el.classList.remove('on');
}
function setBackground(n, fresh) {
  const box = $('#bgs'), name = bgShown || cur.bg;
  let el = box.lastElementChild;
  const isNew = !el || el.dataset.name !== name;
  if (isNew) {
    el = document.createElement('div');
    const cut = n.cut || 'fade';
    el.className = `bg cut-${cut}` + (name === 'pan_wide' ? ' wide' : '');
    el.dataset.name = name;
    const img = document.createElement('div');
    { const u = bgUrl(name); if (u) img.style.backgroundImage = `url(${u})`; }
    setFill(name);
    el.append(img); box.append(el);
    if (name === 'pan_wide') img.style.transform = panTransform(lastPan);
    void el.offsetWidth; el.classList.add('on');
    while (box.children.length > 2) box.firstElementChild.remove();
    if (cut === 'flash') flash('#fff', 700);
  }
  const img = el.firstElementChild;
  if (name === 'pan_wide') {
    const to = cur.pan || lastPan;
    if (!fresh && !calmMotion.matches) img.animate([{ transform:img.style.transform }, { transform:panTransform(to) }], { duration:2400, easing:'cubic-bezier(.45,0,.2,1)' });
    img.style.transform = panTransform(to);
    lastPan = to;
  } else if (isNew) camera(img, n.cam || (n.bg ? 'drift' : cur.cam), n.at || (n.cam ? null : cur.at));
  else if (n.cam) camera(img, n.cam, n.at);
}
function flash(color, ms) { $('#flash').animate([{ opacity:.95, background:color }, { opacity:0, background:color }], ms); }

function setSprites(list, speaker) {
  const box = $('#sprites');
  const who = speaker === 'think' ? 'alexey' : speaker;
  const cast = list.map(([id, pos]) => {
    let [name, pose] = id.split(':');
    if (name === 'liza' && pose === 'norm' && flags.hit && !window.CH2) pose = 'hold';
    return { name, pose, pos };
  });
  const names = cast.map(x => x.name);
  [...box.children].forEach(el => {
    if (!names.includes(el.dataset.name) && !el.dataset.gone) {
      el.dataset.gone = 1; el.classList.remove('on'); setTimeout(() => el.remove(), 700);
    }
  });
  for (const { name, pose, pos } of cast) {
    let el = box.querySelector(`[data-name="${name}"]:not([data-gone])`);
    const fresh = !el;
    if (fresh) {
      el = document.createElement('div'); el.className = 'sprite'; el.dataset.name = name;
      el.innerHTML = '<img alt="">';
      box.append(el);
    }
    const img = el.querySelector('img'), src = `assets/characters/${name}_${pose}.png`;
    if (img.getAttribute('src') !== src) {
      img.setAttribute('src', src);
      if (!fresh) img.animate([{ opacity:.25 }, { opacity:1 }], 260);
    }
    el.style.left = POS[pos][list.length] + 'px';
    if (fresh) void el.offsetWidth;
    el.classList.add('on');
    el.classList.toggle('dim', !!who && names.includes(who) && who !== name);
  }
}

// ═══════ Эффекты ═══════
function add(cls, style = '', html = '') {
  const e = document.createElement('div'); e.className = cls; e.style.cssText = style; e.innerHTML = html;
  $('#effects').append(e); return e;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function worldClass(c) {
  const w = $('#world'); w.className = ''; void w.offsetWidth; if (c) w.className = c;
}
function effect(n) {
  $('#effects').innerHTML = '';
  worldClass('');
  const name = n && n.fx;
  if (!name) return;
  if (['shake', 'heat', 'wake', 'dizzy'].includes(name)) worldClass('fx-' + name);
  if (name === 'aim') add('aim');
  if (name === 'bonk') { add('bonk', '', '<b>БОНК</b><i>★</i><i>★</i><i>★</i>'); worldClass('fx-shake'); }
  if (name === 'fofan') {
    // переводим точку на лбу с учётом того, насколько приближена камера
    const at = cur.at || [50, 50], s = (CAMS[cur.cam] || CAMS.drift)[0][0] * 1.04;
    const [x, y] = n.spotXY.map((v, i) => at[i] + (v - at[i]) * s);
    add('flick', `left:${x * 19.2}px;top:${y * 10.8}px`, '<u></u><u></u><b>ЩЁЛК!</b><i>★</i><i>★</i><i>★</i>');
    worldClass('fx-shake');
    flags.fofan = (flags.fofan || 0) + 1;
    remember(`Фофаны Жанне: ${flags.fofan}`, false);
  }
  if (name.startsWith('got:')) { flags[name.slice(4)] = true; notify(name.slice(4)); showBag(); }
  if (name === 'stink' || name === 'poison') for (let i = 0; i < (name === 'poison' ? 7 : 2); i++)
    add('cloud', `left:${name === 'poison' ? i * 260 - 300 : 700 + i * 300}px;top:${180 + (i % 3) * 170}px;animation-delay:${i * .18}s`);
  if (name === 'poison') worldClass('fx-shake');
  if (name === 'wave') { add('wave'); worldClass('fx-dizzy'); }
  if (name === 'money') for (let i = 0; i < 40; i++) add('cash', `left:${rnd(0, 1860)}px;animation-delay:${rnd(0, 2)}s`, '$');
  if (name === 'confetti') for (let i = 0; i < 110; i++)
    add('confetti', `left:${rnd(0, 1900)}px;animation-delay:${rnd(0, 1.6)}s;background:hsl(${rnd(0, 360)} 85% 62%)`);
  if (name === 'notes') for (let i = 0; i < 12; i++)
    add('note', `left:${rnd(300, 1550)}px;animation-delay:${i * .45}s`, i % 2 ? '♪' : '♫');
  if (name === 'blackout') flash('#000', 1600);
  if (name === 'phone') add('phone', '', '<b>Brawl Stars</b><span>Друзей в сети: 0</span><span>Поиск игроков…</span>');
  if (name === 'phone2031') add('phone die', '', '<b>06:00</b><span>14 июля 2031 года</span><span>Заряд: 1%</span>');
}

const FORMULAS = ['∫ f(x) dx', 'E = mc²', 'a² + b² = c²', 'Σ 1/n²', 'π ≈ 3,1415', 'x = (−b ± √D) / 2a', 'O(n log n)', 'if (sleep) pay();', 'QuiniTOP → ∞', 'ping 8.8.8.8', 'sin²α + cos²α = 1', 'ssh root@college', 'прибыль = n × 500 ₽', '01001010', 'lim x→∞', 'Δ = b² − 4ac'];
function setFormulas(on) {
  const el = $('#formulas');
  if (!on) { el.innerHTML = ''; return; }
  if (el.children.length) return;
  FORMULAS.forEach((f, i) => {
    const s = document.createElement('span'); s.textContent = f;
    s.style.setProperty('--r', 270 + (i % 4) * 135 + 'px');
    s.style.animationDelay = `${-i * .83}s, ${i * .16}s`;
    s.style.animationDuration = `${9 + (i % 4) * 2.5}s, 1.2s`;
    el.append(s);
  });
}

function setSlide(slide) {
  const el = $('#slide');
  if (!slide) { el.classList.remove('on'); el.dataset.n = ''; return; }
  const isNew = el.dataset.n !== String(slide.n);
  el.classList.add('on');
  if (!isNew) return;
  el.dataset.n = slide.n;
  const items = (slide.items || []).map((x, i) => `<li style="animation-delay:${.4 + i * .7}s">${x}</li>`).join('');
  const graph = slide.graph ? '<svg viewBox="0 0 1300 390"><path d="M20 10V370H1290" fill="none" stroke="#3a1422" stroke-width="6"/><polyline points="40,70 220,55 400,80 590,60 760,75 860,310 1000,330 1270,362"/></svg>' : '';
  el.innerHTML = `<small>Слайд ${slide.n} из 4</small><h2>${slide.title}</h2><ul>${items}</ul>${graph}<div class="stars">✦</div>`;
  el.classList.remove('new'); void el.offsetWidth; el.classList.add('new');
}

function setScare(kind) {
  const el = $('#scare');
  el.dataset.kind = kind || '';
  el.classList.toggle('on', !!kind);
}
// Шутка для игрока: герои этого не видят
let jokeTimer = 0, flickers = 0;
function jokeScare() {
  flags.joked = true;
  const mute = on => ['music', 'amb'].forEach(slot => { if (audio[slot]) audio[slot].muted = on; });
  mute(true);                                   // сначала резкая тишина
  clearTimeout(jokeTimer);
  jokeTimer = setTimeout(() => {
    setScare('face'); sfx('scream2');
    jokeTimer = setTimeout(() => { mute(false); if ($('#scare').dataset.kind === 'face') setScare(null); }, 520);
  }, 380);
}

function setIntro(n) {
  const el = $('#intro'), data = n && n.intro;
  el.classList.toggle('on', !!data);
  if (!data) return;
  const [gray, color] = el.querySelectorAll('.shot'), img = el.querySelector('img');
  el.classList.toggle('pose', !!data.sprite);
  gray.hidden = color.hidden = !!data.sprite;
  img.hidden = !data.sprite;
  if (data.sprite) img.src = `assets/characters/${data.sprite.replace(':', '_')}.png`;
  else {
    const [fx, fy] = data.face;
    // сдвигаем кадр так, чтобы лицо оказалось правее карточки
    const k = 1.28, want = [64, 36];
    const origin = [fx, fy].map((v, i) => Math.max(0, Math.min(100, (v * k - want[i]) / (k - 1))));
    for (const layer of [gray, color]) {
      layer.style.backgroundImage = `url(assets/backgrounds/${data.img}.jpg)`;
      layer.style.transformOrigin = `${origin[0]}% ${origin[1]}%`;
      layer.style.animation = 'none'; void layer.offsetWidth; layer.style.animation = '';
    }
    color.style.setProperty('--fx', fx + '%'); color.style.setProperty('--fy', fy + '%');
  }
  el.querySelector('b').textContent = data.name;
  el.querySelector('em').textContent = data.sub;
  el.querySelector('p').textContent = n.t;
  sfx('shutter'); flash('#fff', 500);
}

function showCard(card) {
  const el = $('#card');
  clearTimeout(cardTimer);
  if (!card) { el.classList.remove('on'); return false; }
  el.querySelector('b').textContent = card[0];
  el.querySelector('span').textContent = card[1];
  el.classList.add('on'); sfx('impact', .7);
  cardTimer = setTimeout(closeCard, 2800);
  return true;
}
function closeCard() { clearTimeout(cardTimer); $('#card').classList.remove('on'); play(STORY[idx]); }

// ═══════ «Это запомнят» и предметы ═══════
function remember(text, keep = true) {
  const p = document.createElement('p'); p.textContent = text;
  $('#notes').append(p); sfx('remember');
  if (keep) memories.push(text);
  setTimeout(() => p.remove(), 4200);
}
let noteTimer;
function notify(item) {
  const el = $('#notify');
  el.innerHTML = `<svg><use href="#i-${item}"/></svg><span><small>Получено</small><b>${ITEMS[item]}</b></span>`;
  el.classList.add('on'); sfx('pickup');
  clearTimeout(noteTimer); noteTimer = setTimeout(() => el.classList.remove('on'), 3200);
}
function showBag() {
  $('#bag').innerHTML = Object.keys(ITEMS).filter(k => flags[k])
    .map(k => `<span title="${ITEMS[k]}"><svg><use href="#i-${k}"/></svg></span>`).join('');
}
let flew = false;
function take(item) {
  const first = !flags.took;
  flags[item] = true; flags.took = true;
  if (first && item !== 'paper') { flags.paper_gone = flags.gone_now = true; flew = true; sfx('whoosh'); }
  notify(item); showBag();
  choicesMade.push('Взято с парты: ' + ITEMS[item]);
  render(indexOf('r_' + item));
}
function setDesk(n) {
  $('#desk').classList.toggle('on', !!cur.desk);
  $('#desk').classList.toggle('picking', !!n.pick);
  for (const b of $('#desk').querySelectorAll('button')) {
    const k = b.dataset.item, gone = !!(flags[k] || (k === 'paper' && flags.paper_gone));
    b.classList.toggle('flyaway', k === 'paper' && flew);
    b.classList.toggle('gone', gone && !(k === 'paper' && flew));
    b.disabled = !n.pick || gone;
  }
  flew = false;
}

// ═══════ Луч фонарика ═══════
let beamOn = false, beamTimer = null;
const TARGET = { x:960, y:290 };
function setBeam(n) {
  const el = $('#beam');
  clearTimeout(beamTimer); beamTimer = null; beamOn = !!n.beam;
  el.classList.toggle('on', !!n.beam || cur.lit);
  el.classList.toggle('aiming', !!n.beam);
  el.style.setProperty('--x', (n.beam ? 420 : TARGET.x) + 'px');
  el.style.setProperty('--y', (n.beam ? 620 : TARGET.y) + 'px');
}
function moveBeam(e) {
  if (!beamOn || modalOpen()) return;
  const r = $('#stage').getBoundingClientRect(), k = $('#stage').offsetWidth / r.width;
  const x = (e.clientX - r.left) * k - stageOffset, y = (e.clientY - r.top) * k;
  $('#beam').style.setProperty('--x', x + 'px'); $('#beam').style.setProperty('--y', y + 'px');
  const near = Math.hypot(x - TARGET.x, y - TARGET.y) < 220;
  if (near && !beamTimer) beamTimer = setTimeout(found, 800);
  if (!near) { clearTimeout(beamTimer); beamTimer = null; }
}
function found() {
  if (!beamOn || !playing || modalOpen()) { beamTimer = null; return; }
  beamOn = false; render(nextIndex(idx));
}

// ═══════ Мигающие лампы ═══════
function lamps() {
  const el = $('#lamps'), n = STORY[idx];
  const active = playing && cur.lamps && !cur.lit && !beamOn && settings.lamps && !calmMotion.matches && !modalOpen() && !document.hidden;
  if (active) {
    // неровная серия: свет рвётся, иногда гаснет совсем; тёмный слой накрывает и героев
    const long = Math.random() < .22, steps = 3 + Math.floor(Math.random() * 6);
    const frames = Array.from({ length:steps }, (_, k) =>
      ({ opacity:k % 2 ? Math.random() * .12 : .35 + Math.random() * .5, easing:'step-end' }));
    if (long) frames.splice(steps >> 1, 0, { opacity:.93, easing:'step-end' }, { opacity:.93, easing:'step-end' }, { opacity:.93, easing:'step-end' });
    el.animate([...frames, { opacity:0 }], long ? 1300 + Math.random() * 700 : 250 + Math.random() * 450);
    sfx('crackle', long ? .9 : .45);
    flickers++;
    const calmNow = !interactive(n) && !qte && !n.intro && !n.hold && !cur.scare && !$('#card').classList.contains('on');
    if (settings.scares && !flags.joked && calmNow && (flickers >= 6 || (flickers >= 2 && Math.random() < .18))) jokeScare();
  }
  setTimeout(lamps, 500 + Math.random() ** 2 * 4200);
}

// ═══════ Диалоги ═══════
function nextIndex(i) {
  const from = STORY[i];
  let j = from.goto ? indexOf(from.goto) : i + 1;
  while (j < STORY.length) {
    const n = STORY[j];
    if (n.if && !test(n.if)) j++;
    else if (n.jump) j = indexOf(n.goto);
    else break;
  }
  return j;
}
function stopTimers() {
  clearTimeout(autoTimer); clearTimeout(holdTimer); clearInterval(typing); typing = null;
  stopTimed(); stopQte();
}

function render(i, { silent = false, restore = null } = {}) {
  idx = i;
  hush(); stopTimers();
  let n = STORY[i];
  if (restore) { cur = { ...BASE, ...restore.st }; flags = { ...restore.flags }; }
  else {
    if (n.bg && n.bg !== cur.bg) { cur.at = null; cur.cam = 'drift'; }
    for (const p in BASE) if (n[p] !== undefined) cur[p] = n[p];
  }
  // реплика со случайным вариантом: выпавший запоминается в сохранении
  if (n.variants) {
    const key = 'v' + i;
    if (flags[key] === undefined) {
      let r = Math.random() * 100;
      flags[key] = Math.max(0, n.variants.findIndex(v => (r -= v[0]) < 0));
    }
    const [, t, spoken] = n.variants[flags[key]];
    n = { ...n, t, say:spoken, variant:flags[key] };
  }
  // цензура: пока мат выключен, берём смягчённую реплику
  if (n.clean && !settings.swear) n = { ...n, t:n.clean, say:n.cleanSay, censored:true };
  if (n.hush) hardStop();
  if (n.pick) flags.gone_now = false;
  if (n.setFlag && !flags[n.setFlag]) flags[n.setFlag] = true;
  if (n.clear) n.clear.forEach(k => delete flags[k]);
  if (n.add && flags['a' + i] === undefined) {          // тихое изменение скрытых шкал: один раз на реплику
    flags['a' + i] = 1;
    for (const k in n.add) flags[k] = (flags[k] || 0) + n.add[k];
    window.onScale && window.onScale(n.add);
  }
  if (n.art) setArt(n.art);
  if (n.dictator) store.set('dictator', true);
  clearTimeout(jokeTimer);
  for (const slot of ['music', 'amb']) if (audio[slot]) audio[slot].muted = false;
  const game = $('#game');
  game.dataset.mood = cur.mood;
  game.classList.toggle('box', !!(cur.box || n.choice));
  pickBg(!!restore); showItem(n);
  setBackground(restore ? { ...n, cam:cur.cam, at:cur.at } : n, !!restore);
  setSprites(cur.desk || n.intro ? [] : cur.show, n.w);
  music(cur.music); ambient(cur.amb);
  setDesk(n); setBeam(n); showBag();
  setFormulas(cur.formulas); setSlide(cur.slide); setScare(cur.scare);
  $('#graffiti').classList.toggle('on', cur.graffiti);
  $('#breach').classList.toggle('on', cur.breach);
  $('#choices').innerHTML = ''; $('#choices').className = '';
  $('#sprites').classList.toggle('away', !!n.spot);
  const subs = $('#subs');
  subs.classList.toggle('hidden', interactive(n) || !!n.intro || !n.t);

  if (interactive(n)) {
    setIntro(null); effect(null); showCard(null); stopAuto();
    showActions(n);
    if (n.sfx) sfx(n.sfx);
    autosave(); return;
  }

  const who = n.w ? NAMES[n.w] : null;
  $('#speaker').textContent = who ? who[0] : '';
  $('#speaker').style.color = who ? who[1] : '';
  subs.classList.toggle('narr', !who || n.w === 'think');
  subs.classList.toggle('sing', n.tone === 'sing');
  full = n.t || '';
  $('#text').textContent = '';
  subs.classList.remove('done');
  setIntro(n);
  autosave();
  if (!showCard(n.card)) play(n, silent);
  else if (!silent && n.t) history.push([who ? who[0] : '', n.t, who ? who[1] : '#ffc861']);
}
// Всё, что звучит и движется в момент самой реплики
function play(n, silent = false) {
  effect(n);
  if (n.sfx && n.fx !== 'got:mop') sfx(n.sfx, n.sfx === 'hum' ? .35 : 1);
  if (n.note) remember(n.note);
  if (n.hold) {
    if (window.CH2 && n.t) {                      // реплика с паузой: показываем текст сразу, потом ждём
      if (!silent && !n.card) {
        const who = n.w ? NAMES[n.w] : null;
        history.push([who ? who[0] : '', n.t, who ? who[1] : '#ffc861']);
      }
      say(n); $('#text').textContent = full; $('#subs').classList.add('done');
    }
    const tick = () => { if (modalOpen() || document.hidden) holdTimer = setTimeout(tick, 400); else advance(); };
    holdTimer = setTimeout(tick, n.hold * 1000);
    return;
  }
  if (!silent && !n.card) {
    const who = n.w ? NAMES[n.w] : null;
    history.push([who ? who[0] : n.intro ? n.intro.name : '', n.t, who ? who[1] : '#ffc861']);
  }
  say(n);
  if (n.intro) finish(); else type();
  if (n.qte) startQte(n.qte);
}

function type() {
  clearInterval(typing);
  if (settings.speed >= 100) return finish();
  let k = 0;
  typing = setInterval(() => {
    $('#text').textContent = full.slice(0, ++k);
    if (k >= full.length) finish();
  }, Math.max(8, 68 - settings.speed * .62));
}
function finish() {
  clearInterval(typing); typing = null;
  $('#text').textContent = full;
  $('#subs').classList.add('done');
  if (auto && !speaking && !qte) autoTimer = setTimeout(advance, 1400 + full.length * 35);
}

function advance() {
  if (!playing || modalOpen() || interactive(STORY[idx]) || qte) return;
  if ($('#card').classList.contains('on')) return closeCard();
  if (typing) return finish();
  const i = nextIndex(idx);
  if (i >= STORY.length) return ending();
  render(i);
}

// ═══════ Выбор с таймером ═══════
function button(box, label, action, cls = '', num = 0) {
  const b = document.createElement('button');
  b.className = cls;
  if (num) { const i = document.createElement('i'); i.textContent = num; b.append(i); }
  b.append(label);
  b.onclick = e => { e.stopPropagation(); sfx('click'); action(); };
  box.append(b);
  return b;
}
function heading(text) { const h = document.createElement('h4'); h.textContent = text; $('#choices').append(h); }
function showKeypad(n) {
  const k = n.keypad, box = $('#choices');
  box.className = 'on free keypad';
  heading(k.title || 'Введите код');
  let val = '', tries = 0, busy = false;
  const screen = document.createElement('div'); screen.className = 'kpScreen';
  const info = document.createElement('div'); info.className = 'kpInfo';
  const draw = () => {
    screen.textContent = (val + '····').slice(0, k.code.length).split('').join(' ');
    info.textContent = 'Попыток: ' + (k.max - tries);
  };
  const check = () => {
    if (val === k.code) { busy = true; sfx('success'); setTimeout(() => render(indexOf(k.ok)), 450); return; }
    tries++; val = ''; sfx('fail');
    screen.classList.add('bad'); setTimeout(() => screen.classList.remove('bad'), 450);
    if (tries >= k.max) { busy = true; return setTimeout(() => render(indexOf(k.fail)), 600); }
    draw();
  };
  const press = d => {
    if (busy || val.length >= k.code.length) return;
    val += d; sfx('click'); draw();
    if (val.length === k.code.length) { busy = true; setTimeout(() => { busy = false; check(); }, 250); }
  };
  const back = () => { if (!busy) { val = val.slice(0, -1); draw(); } };
  const pad = document.createElement('div'); pad.className = 'kpPad';
  for (const d of ['1','2','3','4','5','6','7','8','9','←','0','C']) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = d;
    if ((k.worn || []).includes(+d) && /\d/.test(d)) b.className = 'worn';
    b.onclick = e => { e.stopPropagation(); if (d === '←') back(); else if (d === 'C') { if (!busy) { val = ''; draw(); } } else press(d); };
    pad.append(b);
  }
  box.append(screen, info, pad);
  if (k.leave) button(box, 'Отойти от двери', () => render(indexOf(k.leave)), 'leave');
  window.kpPress = press; window.kpBack = back;
  draw();
}
function showC4(n) {
  const k = n.c4, box = $('#choices'), W = 7, H = 6;
  box.className = 'on free c4';
  heading(k.title || '«4 в ряд»');
  const g = Array.from({ length:H }, () => Array(W).fill(0));
  let turn = 1, busy = false, over = false;
  const info = document.createElement('div'); info.className = 'c4Info';
  const board = document.createElement('div'); board.className = 'c4Board';
  const cells = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const d = document.createElement('div'); d.className = 'c4Cell'; cells.push(d); board.append(d);
  }
  const heads = document.createElement('div'); heads.className = 'c4Heads';
  const dirs = [[0,1],[1,0],[1,1],[1,-1]];
  const win4 = (b, p) => {
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) for (const [dr, dc] of dirs) {
      let ok = true;
      for (let i = 0; i < 4 && ok; i++) { const rr = r + dr * i, cc = c + dc * i; ok = rr >= 0 && rr < H && cc >= 0 && cc < W && b[rr][cc] === p; }
      if (ok) return true;
    }
    return false;
  };
  const rowOf = (b, c) => { for (let r = H - 1; r >= 0; r--) if (!b[r][c]) return r; return -1; };
  const full = b => b[0].every(x => x);
  const paint = () => {
    g.forEach((row, r) => row.forEach((v, c) => { cells[r * W + c].className = 'c4Cell' + (v === 1 ? ' p1' : v === 2 ? ' p2' : ''); }));
    info.textContent = over ? '' : (turn === 1 ? 'Твой ход, Лёша' : 'Думает Фуст…');
  };
  const score = (b, p) => {
    let s = 0; const q = p === 1 ? 2 : 1;
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) for (const [dr, dc] of dirs) {
      let a = 0, o = 0, ok = true;
      for (let i = 0; i < 4; i++) { const rr = r + dr * i, cc = c + dc * i; if (rr < 0 || rr >= H || cc < 0 || cc >= W) { ok = false; break; } if (b[rr][cc] === p) a++; else if (b[rr][cc] === q) o++; }
      if (ok && !o) s += a === 3 ? 6 : a === 2 ? 2 : a === 1 ? .2 : 0;
      if (ok && !a) s -= o === 3 ? 7 : o === 2 ? 1.5 : 0;
    }
    return s;
  };
  const aiMove = () => {
    const cols = [...Array(W).keys()].filter(c => rowOf(g, c) >= 0);
    for (const c of cols) { const r = rowOf(g, c); g[r][c] = 2; const w = win4(g, 2); g[r][c] = 0; if (w) return c; }
    for (const c of cols) { const r = rowOf(g, c); g[r][c] = 1; const w = win4(g, 1); g[r][c] = 0; if (w) return c; }
    let best = [], bs = -1e9;
    for (const c of cols) {
      const r = rowOf(g, c); g[r][c] = 2; let v = score(g, 2) - Math.abs(c - 3) * .15;
      if (r > 0) { g[r - 1][c] = 1; if (win4(g, 1)) v -= 50; g[r - 1][c] = 0; }
      g[r][c] = 0; v += Math.random() * 2.2;
      if (v > bs) { bs = v; best = [c]; }
    }
    return best[0];
  };
  const finish = res => {
    over = true; busy = true; paint();
    const target = res === 'win' ? k.ok : res === 'lose' ? k.fail : (k.draw || k.fail);
    if (res === 'win' && k.flag) flags[k.flag] = true;
    sfx(res === 'win' ? 'success' : 'fail');
    info.textContent = res === 'win' ? 'Четыре в ряд! Победа' : res === 'lose' ? 'Фуст собрал четыре' : 'Ничья';
    setTimeout(() => render(indexOf(target)), 1100);
  };
  const drop = (c, p) => {
    const r = rowOf(g, c); if (r < 0) return false;
    g[r][c] = p; sfx('click'); paint();
    if (win4(g, p)) { finish(p === 1 ? 'win' : 'lose'); return true; }
    if (full(g)) { finish('draw'); return true; }
    return true;
  };
  const play = c => {
    if (busy || over || turn !== 1) return;
    if (!drop(c, 1) || over) return;
    turn = 2; busy = true; paint();
    setTimeout(() => { busy = false; if (over) return; drop(aiMove(), 2); if (!over) { turn = 1; paint(); } }, 650);
  };
  for (let c = 0; c < W; c++) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = '▼'; b.setAttribute('aria-label', 'Колонка ' + (c + 1));
    b.onclick = e => { e.stopPropagation(); play(c); }; heads.append(b);
  }
  box.append(info, heads, board);
  const skip = button(box, 'Пропустить партию (для тестеров)', () => { if (!over) finish('win'); }, 'leave');
  skip.id = 'c4skip';
  window.c4Key = c => play(c);
  window.c4Auto = res => { if (!over) finish(res); };
  paint();
}
function showActions(n) {
  if (n.keypad) return showKeypad(n);
  if (n.c4) return showC4(n);
  const box = $('#choices');
  if (n.choice) {
    box.className = 'on';
    heading(n.choice);
    const row = document.createElement('div'); row.className = 'opts';
    const available = n.options.filter(o => !o[3] || test(o[3]));
    const select = ([label, target, set, , note], late) => {
      stopTimed();
      history.push(['Выбор', label, '#ffc861']);
      choicesMade.push(label + (late ? ' (время вышло)' : ''));
      if (set) flags[set] = true;
      sfx('impact', .6);
      render(indexOf(target));
      if (note) remember(note);
    };
    available.forEach((o, k) => {
      const b = button(row, o[0], () => select(o), '', k + 1);
      if (window.BETA && (o[5] || (n.time && k === Math.min(n.def || 0, available.length - 1)))) {   // подсказки беты: что это изменит
        const hint = document.createElement('small'); hint.className = 'betaHint';
        hint.textContent = [n.time && k === Math.min(n.def || 0, available.length - 1) ? 'по умолчанию' : '', o[5] || ''].filter(Boolean).join(' · ');
        b.append(hint);
      }
    });
    box.append(row);
    if (settings.timed && n.time) {
      const bar = document.createElement('div'); bar.className = 'time'; bar.innerHTML = '<b></b>';
      box.append(bar);
      startTimed(bar, n.time, () => select(available[Math.min(n.def || 0, available.length - 1)], true));
    }
  } else {
    box.className = 'on free';
    if (n.spot) {
      heading(n.spot);
      button(box, 'Парта Артемия', () => render(indexOf('desk_open')), 'hot');
      button(box, 'Выйти из кабинета', () => render(indexOf('corridor')), 'leave');
    } else if (n.pick) {
      const left = ['light', 'paper', 'drive'].filter(k => !flags[k] && !(k === 'paper' && flags.paper_gone));
      heading(left.length ? n.pick : 'Больше здесь брать нечего');
      button(box, 'Отойти от парты', () => render(indexOf(flags.took ? 'corridor' : 'refuse')), 'leave');
    } else if (n.beam) {
      heading(n.beam);
      button(box, 'Навести луч на шорох', found, 'leave');
    }
  }
}
function startTimed(bar, seconds, done) {
  const state = timed = { left:seconds * 1000, last:performance.now(), tick:Math.ceil(seconds) };
  const step = now => {
    if (timed !== state) return;
    if (!modalOpen() && !document.hidden) state.left -= Math.min(100, now - state.last);
    state.last = now;
    bar.firstElementChild.style.transform = `scaleX(${Math.max(0, state.left / (seconds * 1000))})`;
    bar.classList.toggle('hurry', state.left < 3500);
    const s = Math.ceil(state.left / 1000);
    if (s < state.tick && s <= 4 && s > 0) sfx('tick');
    state.tick = s;
    if (state.left <= 0) { timed = null; return done(); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function stopTimed() { timed = null; }

// ═══════ Быстрые действия ═══════
function startQte(q) {
  const state = qte = { ...q, hits:0, left:q.time * 1000, last:performance.now(), wait:900 };
  const el = $('#qte'), ring = el.querySelector('.ring');
  el.querySelector('b').textContent = q.text;
  const count = () => {
    const button = el.querySelector('button'), left = q.need - state.hits;
    button.innerHTML = q.need > 1 ? `<strong>${left}</strong>ещё нажать` : (isPhone() ? 'ЖМИ' : 'ПРОБЕЛ');
    el.querySelector('small').textContent = q.need > 1 ? `${isPhone() ? 'Жми на кнопку' : 'Жми пробел'}: ${state.hits} из ${q.need}` : (isPhone() ? 'Нажми на кнопку один раз' : 'Нажми пробел один раз');
  };
  state.count = count; count();
  ring.style.strokeDashoffset = 0;
  const step = now => {
    if (qte !== state) return;
    const dt = !modalOpen() && !document.hidden ? Math.min(100, now - state.last) : 0;
    state.last = now;
    if (window.dev?.autoQte && state.wait <= 0) return endQte(true);
    if (state.wait > 0) {
      state.wait -= dt;
      if (state.wait <= 0) { el.classList.add('on'); sfx('riser', .5); }
    } else if (settings.timed) {
      state.left -= dt;
      ring.style.strokeDashoffset = 565.5 * (1 - Math.max(0, state.left / (q.time * 1000)));
      if (state.left <= 0) return endQte(false);
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// После быстрых действий лишние нажатия какое-то время не листают сцены
let lockUntil = 0, lockTimer = 0;
const locked = () => performance.now() < lockUntil;
function lock(ms) {
  lockUntil = Math.max(lockUntil, performance.now() + ms);
  $('#game').classList.add('locked');
  clearTimeout(lockTimer);
  lockTimer = setTimeout(() => $('#game').classList.remove('locked'), lockUntil - performance.now());
}
function tapQte() {
  if (!qte || qte.wait > 0 || modalOpen()) return;
  qte.hits++; qte.count(); sfx('click');
  const b = $('#qte button'); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 90);
  if (qte.hits >= qte.need) endQte(true);
}
function endQte(ok) {
  const q = qte;
  stopQte();
  if (!window.dev?.autoQte) lock(3000);
  flags[q.flag] = ok;
  sfx(ok ? 'win' : 'fail');
  toast(ok ? q.ok : q.fail);
  choicesMade.push(`${q.text.replace('!', '')}: ${ok ? 'успел' : 'не успел'}`);
  autoTimer = setTimeout(() => { if (typing) finish(); advance(); }, 900);
}
function stopQte() { qte = null; $('#qte').classList.remove('on'); }

function stopAuto() { auto = false; clearTimeout(autoTimer); $('#btnAuto').classList.remove('active'); }
function toggleAuto() {
  const on = !auto; stopAuto(); auto = on;
  $('#btnAuto').classList.toggle('active', on);
  if (on && !typing && !speaking) autoTimer = setTimeout(advance, 900);
}

// ═══════ Сохранения ═══════
const snapshot = () => ({ i:idx, st:{ ...cur }, flags:{ ...flags }, history:history.slice(-200), choices:[...choicesMade], memories:[...memories], time:Date.now() });
function autosave() { store.set('auto', snapshot()); }
function latest() {
  return [store.get('auto'), ...store.get('slots', [])].filter(Boolean).sort((a, b) => b.time - a.time)[0];
}
function loadSave(d) {
  closeModal(); enterGame();
  history = [...d.history]; choicesMade = [...(d.choices || [])]; memories = [...(d.memories || [])];
  if (d.st.pan) lastPan = d.st.pan;
  render(Math.min(d.i, STORY.length - 1), { silent:true, restore:d });
}

// ═══════ Экраны ═══════
function clearScene() {
  hush(); stopTimers(); silence(); showCard(null); effect(null); setScare(null); setIntro(null); setSlide(null); setFormulas(false);
  $('#bgs').innerHTML = ''; $('#sprites').innerHTML = ''; $('#notes').innerHTML = ''; $('#choices').className = ''; $('#choices').innerHTML = '';
  $('#notify').classList.remove('on'); beamOn = false;
}
function enterGame() {
  stopAnomaly(); clearScene();
  playing = true; stopAuto(); flickers = 0;
  $('#menu').classList.add('hidden'); $('#end').classList.add('hidden');
}
function newGame() {
  closeModal(); enterGame();
  history = []; choicesMade = []; memories = []; flags = {}; cur = { ...BASE }; lastPan = [792, 336, .754]; setArt('play');
  render(0);
}
function setArt(name) {          // обложка меню меняется по ходу истории
  if (name) store.set('art', name);
  $('#menu').dataset.art = store.get('art', 'play');
}
function toMenu() {
  playing = false; stopAuto(); closeModal(); clearScene(); setArt(); setFill('title');
  $('#end').classList.add('hidden'); $('#menu').classList.remove('hidden');
  $('#btnContinue').disabled = !latest();
  menuSound();
  scheduleAnomaly();
}
function menuSound() {           // пока Артемий не диктатор, в меню тепло и поют птицы
  const dark = store.get('dictator');
  music(dark ? 'calm' : 'warm'); ambient(dark ? null : 'birds');
}
function ending() {
  playing = false; stopAuto(); hush(); stopTimers(); silence(); ambient(null); music('dark'); sfx('impact');
  store.set('dictator', true); setArt('end');
  const blocks = [
    ['Ваши решения', choicesMade.length ? choicesMade : ['Вы никуда не вмешивались']],
    ['Это запомнят', memories.length ? memories : ['Никто ничего не запомнил']],
    ['Итог', [`Фофанов Жанне: ${flags.fofan || 0}`,
      'Взято: ' + (Object.keys(ITEMS).filter(k => flags[k]).map(k => ITEMS[k].toLowerCase()).join(', ') || 'ничего'),
      'Жанна: не найдена']]
  ];
  $('#recap').replaceChildren(...blocks.map(([title, lines]) => {
    const d = document.createElement('div');
    const h = document.createElement('h5'); h.textContent = title; d.append(h);
    for (const line of lines) { const p = document.createElement('p'); p.textContent = line; d.append(p); }
    return d;
  }));
  $('#end').classList.remove('hidden');
}

// ═══════ Аномалии меню: после того как Артемий стал диктатором ═══════
let anomalyTimer = 0, anomalyFrame = 0, adAudio = null, counting = 0;
const inMenu = () => !$('#menu').classList.contains('hidden') && !playing;
function scheduleAnomaly(delay = rnd(10000, 30000)) {
  clearTimeout(anomalyTimer);
  if (!store.get('dictator')) return;
  anomalyTimer = setTimeout(() => {
    if (!inMenu() || modalOpen() || document.hidden) return scheduleAnomaly(5000);
    anomaly();
  }, delay);
}
function noise(on) {
  cancelAnimationFrame(anomalyFrame);
  const el = $('#anomaly'), canvas = el.querySelector('canvas'), c = canvas.getContext('2d');
  el.classList.toggle('noise', on);
  if (!on) return;
  sfx('static'); sfx('glitch');
  const img = c.createImageData(320, 180);
  const draw = () => {
    const shift = Math.random() * 180 | 0;
    for (let y = 0; y < 180; y++) for (let x = 0; x < 320; x++) {
      const p = (y * 320 + x) * 4, v = Math.random() * (Math.abs(y - shift) < 9 ? 255 : 150);
      img.data[p] = img.data[p + 1] = img.data[p + 2] = v; img.data[p + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    anomalyFrame = requestAnimationFrame(draw);
  };
  draw();
}
function anomaly() {
  const el = $('#anomaly'), left = el.querySelector('.copy span');
  el.classList.remove('hidden', 'show');
  noise(true);
  anomalyTimer = setTimeout(() => {
    noise(false); el.classList.add('show');
    if (audio.music) audio.music.pause();
    adAudio = new Audio(asset('assets/music/ad.mp3')); adAudio.loop = true; adAudio.volume = Math.min(1, settings.sfx * .7); adAudio.play().catch(() => {});
    if (settings.voice && Voice.supported) Voice.speak('Связь только через QuiniTOP! Месяц или год?', 'artemy', null, { volume:settings.voiceVol, rate:settings.voiceRate, chosen:settings.voices.artemy });
    let s = 15;
    const count = () => left.textContent = `Реклама закончится через ${s} с`;
    count();
    counting = setInterval(() => { s--; count(); }, 1000);
    anomalyTimer = setTimeout(() => {
      endAd(); el.classList.remove('show'); noise(true);
      anomalyTimer = setTimeout(() => { stopAnomaly(); scheduleAnomaly(); }, 800);
    }, 15000);
  }, 800);
}
function endAd() {
  clearInterval(counting);
  if (adAudio) { adAudio.pause(); adAudio = null; Voice.stop(); }
  if (audio.music) audio.music.play().catch(() => {});
}
function stopAnomaly() {
  clearTimeout(anomalyTimer); noise(false); endAd();
  const el = $('#anomaly'); el.classList.add('hidden'); el.classList.remove('show');
}

// ═══════ Окна ═══════
function openModal(title) {
  stopAuto(); hush();
  $('#modalTitle').textContent = title; $('#modalBody').innerHTML = '';
  $('#modal').classList.remove('hidden');
  return $('#modalBody');
}
function closeModal() {
  if (!modalOpen()) return;
  $('#modal').classList.add('hidden'); hush();
}
function showHistory() {
  const b = openModal('История диалогов');
  for (const [who, text, color] of history) {
    const p = document.createElement('p'); p.className = 'line';
    if (who) { const n = document.createElement('b'); n.textContent = who; n.style.color = color; p.append(n); }
    p.append(text); b.append(p);
  }
  b.scrollTop = b.scrollHeight;
}
function showSlots(mode) {
  const b = openModal(mode === 'save' ? 'Сохранить игру' : 'Загрузить игру');
  const grid = document.createElement('div'); grid.className = 'slots'; b.append(grid);
  const slots = store.get('slots', []);
  const items = [0,1,2,3,4,5].map(k => ({ k, d:slots[k], name:`Ячейка ${k + 1}` }));
  if (mode === 'load') items.unshift({ d:store.get('auto'), name:'Автосохранение' });
  for (const { k, d, name } of items) {
    const el = document.createElement('button'); el.className = 'slot';
    const label = document.createElement('span');
    if (d && STORY[d.i]) {
      { const u = bgUrl(d.st.bg); if (u) el.style.backgroundImage = `url(${u})`; }
      const n = STORY[d.i], line = (!settings.swear && n.clean) || n.t || n.choice || n.pick || n.spot || n.beam || '…';
      label.textContent = `${name} · ${new Date(d.time).toLocaleString('ru-RU')} — ${line.slice(0, 60)}`;
    } else label.textContent = `${name} · пусто`;
    el.append(label);
    el.disabled = mode === 'load' && !d;
    el.onclick = () => {
      if (mode === 'load') return loadSave(d);
      slots[k] = snapshot();
      const ok = store.set('slots', slots);
      showSlots('save'); toast(ok ? 'Игра сохранена' : 'Браузер не разрешил сохранение');
    };
    grid.append(el);
  }
}
function slider(b, key, name, min, max, step, onInput) {
  const r = document.createElement('label'); r.className = 'row';
  r.innerHTML = `<span>${name}</span><input type="range" id="s-${key}" min="${min}" max="${max}" step="${step}"><output></output>`;
  const input = r.querySelector('input'), out = r.querySelector('output');
  const shown = () => out.textContent = Math.round(settings[key] / (max > 2 ? max : 1) * 100) + '%';
  input.value = settings[key]; shown();
  input.oninput = () => { settings[key] = +input.value; shown(); saveSettings(); onInput?.(); };
  b.append(r);
}
function check(b, key, name, note, onChange) {
  const r = document.createElement('label'); r.className = 'row';
  r.innerHTML = `<span>${name}</span><span><input type="checkbox" id="s-${key}"> ${note}</span>`;
  const box = r.querySelector('input'); box.checked = settings[key];
  box.onchange = () => { settings[key] = box.checked; saveSettings(); onChange?.(); };
  b.append(r);
}
function showSettings() {
  const b = openModal('Настройки');
  const volumes = () => {
    if (audio.music) { clearInterval(audio.music.fader); audio.music.volume = musicLevel(); }
    if (audio.amb) { clearInterval(audio.amb.fader); audio.amb.volume = Math.min(1, settings.sfx * (AMB[audio.ambName] ?? .4)); }
  };
  slider(b, 'music', 'Музыка', 0, 1, .01, volumes);
  slider(b, 'sfx', 'Звуки', 0, 1, .01, volumes);
  slider(b, 'speed', 'Скорость текста', 0, 100, 1);
  check(b, 'swear', 'Нецензурная лексика', 'мат в репликах', () => { toast(settings.swear ? 'Мат включён: заработает со следующей реплики' : 'Цензура включена'); });
  check(b, 'timed', 'Таймер выборов', 'решать на время');
  check(b, 'scares', 'Случайный скример', 'пугать при мигании ламп');
  check(b, 'lamps', 'Мигание ламп', 'включено');
  const ui = document.createElement('div'); ui.className = 'row';
  const uiLabel = document.createElement('span'); uiLabel.textContent = 'Интерфейс';
  const uiSel = document.createElement('select'); uiSel.setAttribute('aria-label', 'Интерфейс');
  uiSel.add(new Option('Автоматически', 'auto')); uiSel.add(new Option('Для телефона (крупный)', 'phone')); uiSel.add(new Option('Для компьютера', 'desktop'));
  uiSel.value = settings.ui; uiSel.onchange = () => { settings.ui = uiSel.value; saveSettings(); resize(); };
  ui.append(uiLabel, uiSel); b.append(ui);
  const head = document.createElement('h4'); head.textContent = 'Озвучка'; b.append(head);
  check(b, 'voice', 'Читать вслух', 'включено', () => { if (!settings.voice) hush(); });
  slider(b, 'voiceVol', 'Громкость голоса', 0, 1, .05);
  slider(b, 'voiceRate', 'Темп речи', .6, 1.5, .05);
  const list = Voice.list();
  const p = document.createElement('p'); p.className = 'line';
  p.textContent = list.length > 2
    ? `Найдено русских голосов: ${list.length}.`
    : 'Больше голосов на Mac: Системные настройки → Универсальный доступ → Устный контент (или «Чтение и озвучивание») → Системный голос → Управлять голосами → Русский. Скачайте «Милена (улучшенный)», «Юрий (расширенный)», «Катя» и перезапустите браузер.';
  b.append(p);
  for (const [role, c] of Object.entries(Voice.CAST)) {
    const r = document.createElement('div'); r.className = 'row';
    const label = document.createElement('span'); label.textContent = c.name;
    const sel = document.createElement('select'); sel.id = 'v-' + role; sel.setAttribute('aria-label', 'Голос: ' + c.name);
    sel.add(new Option('Подобрать автоматически', ''));
    for (const v of list) sel.add(new Option(v.name, v.voiceURI));
    sel.value = settings.voices[role] || '';
    sel.onchange = () => { settings.voices[role] = sel.value; saveSettings(); };
    const probe = document.createElement('button'); probe.textContent = '▶'; probe.title = 'Прослушать';
    probe.onclick = () => Voice.speak(c.sample, role, null, { volume:settings.voiceVol, rate:settings.voiceRate, chosen:settings.voices[role] });
    r.append(label, sel, probe); b.append(r);
  }
}
function fullscreen() {
  const d = document, el = d.documentElement;
  if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
}
let toastTimer;
function toast(t) {
  const el = $('#toast'); el.textContent = t; el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 1800);
}

// ═══════ Управление ═══════
const ACTIONS = {
  start:newGame, continue:() => { const d = latest(); d && loadSave(d); },
  history:showHistory, auto:toggleAuto, save:() => showSlots('save'), load:() => showSlots('load'),
  settings:showSettings, changelog:() => showChangelog(), full:fullscreen, close:closeModal, menu:toMenu
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b) { e.stopPropagation(); b.blur(); sfx('click'); ACTIONS[b.dataset.act](); return; }
  if (e.target.closest('#anomaly')) { stopAnomaly(); scheduleAnomaly(); return; }
  if (e.target.closest('#game') && !e.target.closest('button, #bar')) {
    if (locked()) return lock(900);          // пока игрок продолжает тапать, пауза не кончается
    advance();
  }
});
document.addEventListener('keydown', e => {
  if (e.target.matches?.('input[type=search],input[type=text],textarea') && e.code !== 'Escape') return;   // печатаем в поиске
  if (!$('#splash').classList.contains('hidden')) return $('#splash').click();
  if (!$('#anomaly').classList.contains('hidden')) { stopAnomaly(); scheduleAnomaly(); return; }
  if (e.code === 'Escape') return modalOpen() ? closeModal() : playing && showSettings();
  if (e.code === 'KeyF' && !e.metaKey && !e.ctrlKey) return fullscreen();
  if (modalOpen() || !playing || e.repeat) return;
  if (locked() && !qte && /^(Space|Enter|NumpadEnter|Digit[1-5]|Numpad[1-5])$/.test(e.code)) { e.preventDefault(); return lock(900); }
  if (e.code === 'Space' || e.code === 'Enter') {
    if (qte) { e.preventDefault(); return tapQte(); }
    if (!e.target.closest('button')) { e.preventDefault(); advance(); }
  }
  if (e.code === 'KeyH') showHistory();
  if (STORY[idx].keypad && window.kpPress) {
    const dg = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    if (dg) return window.kpPress(dg[1]);
    if (e.code === 'Backspace') return window.kpBack();
  }
  const num = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
  if (num && STORY[idx].choice) $('#choices .opts')?.children[num[1] - 1]?.click();
});
$('#qte button').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tapQte(); });
$('#splash').onclick = e => { e.stopPropagation(); if (!ready) return; $('#splash').classList.add('hidden'); menuSound(); scheduleAnomaly(); };

let stageOffset = 0;
const isPhone = () => settings.ui === 'phone' || (settings.ui === 'auto' &&
  (matchMedia('(pointer:coarse)').matches ? Math.min(innerWidth, innerHeight) < 820 : innerHeight < 520));
function resize() {
  const w = innerWidth, h = innerHeight, phone = isPhone();
  // сцена растягивается на весь экран: логическая картинка 1920×1080 стоит по центру, по бокам — размытый фон
  const W = Math.round(Math.min(2560, Math.max(1920, 1080 * w / h)));
  stageOffset = (W - 1920) / 2;
  const st = $('#stage');
  st.style.width = W + 'px'; st.style.setProperty('--ox', stageOffset + 'px');
  const k = Math.min(w / W, h / 1080);
  st.style.transform = `translate(-50%,-50%) scale(${k})`;
  document.documentElement.classList.toggle('phone', phone);
  document.documentElement.classList.toggle('portrait', phone && h > w);
  document.documentElement.classList.toggle('shortScreen', !phone && h < 640);
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 150));
visualViewport?.addEventListener('resize', resize); resize();
// «Повернуть телефон»: по касанию пробуем раскрыть на весь экран и закрепить горизонталь
$('#rotate').addEventListener('pointerdown', () => {
  fullscreen();
  screen.orientation?.lock?.('landscape').catch(() => {});
});
// на iPhone полноэкранного режима у страницы нет — не показываем бесполезную кнопку
if (!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen))
  document.querySelectorAll('[data-act=full]').forEach(b => b.hidden = true);

// ——— Пылинки и плёночное зерно ———
const ctx = $('#particles').getContext('2d');
const dust = Array.from({ length:120 }, () => ({ x:rnd(0, 1920), y:rnd(0, 1080), r:rnd(.6, 3.2), p:rnd(0, 7) }));
const COLORS = { warm:'255,225,150', heat:'255,230,190', cold:'170,200,205', toxic:'140,255,120', memory:'255,240,210', sleep:'150,160,190' };
const grain = $('#grain').getContext('2d');
const noiseImage = grain.createImageData(480, 270);
let frame = 0;
(function tick(t) {
  ctx.clearRect(0, 0, 1920, 1080);
  const c = COLORS[cur.mood] || COLORS.warm;
  for (const d of dust) {
    d.y += (cur.mood === 'toxic' ? -.6 : .18) * d.r / 2; d.x += Math.sin(t / 2000 + d.p) * .35;
    if (d.y > 1085) d.y = -5; if (d.y < -5) d.y = 1085;
    ctx.fillStyle = `rgba(${c},${.16 + .22 * Math.sin(t / 900 + d.p) ** 2})`;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill();
  }
  if (false) {   // зерно отключено
    const px = noiseImage.data;
    for (let i = 0; i < px.length; i += 4) { px[i] = px[i + 1] = px[i + 2] = Math.random() * 255; px[i + 3] = 255; }
    grain.putImageData(noiseImage, 0, 0);
  }
  requestAnimationFrame(tick);
})(0);

$('#desk').querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); take(b.dataset.item); });
$('#stage').addEventListener('pointermove', moveBeam);
$('#stage').addEventListener('pointerdown', moveBeam);
setArt(); lamps();
$('#btnContinue').disabled = !latest();
addEventListener('pagehide', () => Voice.stop());
