'use strict';
/* Озвучка голосами самого браузера (Web Speech API).
   Реплика читается одним куском, а точки внутри неё заменяются на запятые,
   чтобы голос не зависал на каждом предложении. */
const Voice = (() => {
  const synth = window.speechSynthesis;
  // pitch — высота, rate — темп, sex — какой голос предпочесть, slot — какой по счёту из подходящих
  const CAST = {
    narrator:{ name:'Рассказчик', sex:'m', pitch:.95, rate:1.04, slot:0, sample:'Ничего не предвещало беды.' },
    alexey:{ name:'Лёша', sex:'m', pitch:1.04, rate:1.1, slot:1, sample:'Опа, кто у нас тут!' },
    shamil:{ name:'Шамиль', sex:'m', pitch:.78, rate:.98, slot:2, sample:'Вы же наши лучшие подруги.' },
    artemy:{ name:'Артемий', sex:'m', pitch:.86, rate:.94, slot:3, sample:'Спокойно. QuiniTOP есть.' },
    student:{ name:'Студент', sex:'m', pitch:1.15, rate:1.08, slot:4, sample:'Не открывается!' },
    guard:{ name:'Охранник', sex:'m', pitch:.35, rate:.72, slot:2, sample:'Есть чё похавать?' },
    zhanna:{ name:'Жанна', sex:'f', pitch:1.16, rate:1.18, slot:0, sample:'Элитную! Баварскую! Колбасу!' },
    liza:{ name:'Лиза', sex:'f', pitch:1.16, rate:.98, slot:1, sample:'Жанна… Б в другой стороне.' },
    teacher:{ name:'Преподаватель', sex:'f', pitch:.8, rate:.96, slot:2, sample:'Перерыв.' },
    artem:{ name:'Артём', sex:'m', pitch:1.1, rate:1.14, slot:3, sample:'Это же как в Метро!' },
    mikhalych:{ name:'Михалыч', sex:'m', pitch:.7, rate:.9, slot:4, sample:'Вы кто? Кусаетесь?' },
    zina:{ name:'Зина', sex:'f', pitch:.88, rate:.92, slot:2, sample:'В супе душа.' },
    rita:{ name:'Рита', sex:'f', pitch:1.04, rate:1.04, slot:3, sample:'Давайте один кадр.' },
    mom:{ name:'Голос мамы', sex:'f', pitch:.95, rate:.98, slot:4, sample:'Шамиль, ты поел?' },
    baba:{ name:'Бабуля', sex:'f', pitch:.82, rate:.9, slot:2, sample:'Пирожки ждут.' }
  };
  const TONES = {
    shout:{ pitch:1.12, rate:1.1, vol:1 },
    panic:{ pitch:1.18, rate:1.2, vol:1 },
    whisper:{ pitch:.9, rate:.9, vol:.5 },
    sleepy:{ pitch:.85, rate:.78, vol:.8 },
    grim:{ pitch:.86, rate:.92, vol:.9 },
    think:{ pitch:.96, rate:1, vol:.65 },
    sing:{ pitch:1.3, rate:.68, vol:.8 }
  };
  const MALE = /yuri|юрий|pavel|павел|dmitr|дмитр|maxim|максим|artem|артем|eddy|reed|rocko|grandpa|(^|[^fe])male/i;
  const FEMALE = /milena|милена|katya|катя|irina|ирина|svetlana|светлана|dariya|дарья|google|flo|sandy|shelley|grandma|female/i;
  const NOVELTY = /eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i;      // «игрушечные» голоса macOS
  const BETTER = /natural|neural|premium|enhanced|online|улучш|расшир|премиум|siri/i;
  let voices = [], token = 0, live = [], watchdog = 0;

  const score = v => (BETTER.test(v.name + ' ' + v.voiceURI) ? 4 : 0) + (NOVELTY.test(v.name) ? -8 : 0) + (/compact/i.test(v.voiceURI) ? -1 : 0);
  function refresh() {
    voices = synth ? synth.getVoices().filter(v => /^ru/i.test(v.lang)) : [];
    voices.sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
  }
  if (synth) { refresh(); synth.addEventListener?.('voiceschanged', refresh); }

  // Разным героям — разные голоса, если в системе их несколько
  function pick(role, chosen) {
    const own = voices.find(v => v.voiceURI === chosen);
    if (own) return own;
    const good = voices.filter(v => !NOVELTY.test(v.name));
    const pool = good.length ? good : voices;
    const c = CAST[role];
    const same = pool.filter(v => (c.sex === 'm' ? MALE : FEMALE).test(v.name));
    const list = same.length ? same : pool;
    return list.length ? list[c.slot % list.length] : null;
  }

  function stop() {
    token++; live = []; clearTimeout(watchdog);
    synth?.cancel();
  }

  function prepare(text) {
    return text
      .replace(/\([^)]*\)/g, '')
      .replace(/[♪«»"]/g, '')
      .replace(/I respect bees/g, 'ай риспэ́кт биз')
      .replace(/I have a broken ace/g, 'ай хэв э броукэн эйс')
      .replace(/Roblox/g, 'Роблокс')
      .replace(/QuiniTOP/g, 'Куини топ')
      .replace(/Brawl Stars/g, 'Бравл Старс')
      .replace(/ВЕЛИКОГО ДИКТАТОРА МИСТЕРА ШТРАУСА АРТЕМИЯ ТРЕТЬЕГО|ЕСТЬ ЧЁ ПОХАВАТЬ/g, s => s.toLowerCase())
      .replace(/(\d) ноября 2026 года/g, '$1 ноября две тысячи двадцать шестого года')
      .replace(/…(?=\s*[а-яё0-9])/gi, ', ')             // многоточие в середине — короткая пауза
      .replace(/([а-яё0-9])\.\s+(?=[А-ЯЁ])/g, '$1, ')   // точка в середине — тоже
      .replace(/…/g, '.')
      .replace(/\s*—\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Режем только очень длинное: некоторые браузеры обрывают фразы длиннее 200 знаков
  function chunks(s) {
    if (s.length <= 190) return [s];
    const out = [''];
    for (const part of s.split(/(?<=[,.!?])\s/)) {
      if ((out[out.length - 1] + part).length > 190) out.push('');
      out[out.length - 1] += part + ' ';
    }
    return out.map(x => x.trim()).filter(Boolean);
  }

  function speak(text, role, tone, opt, done) {
    stop();
    if (!synth) return done?.();
    const my = token, c = CAST[role] || CAST.narrator, t = TONES[tone] || { pitch:1, rate:1, vol:1 };
    const voice = pick(CAST[role] ? role : 'narrator', opt.chosen);
    const male = voice && MALE.test(voice.name);
    const shift = c.sex === 'm' && !male ? .72 : 1;     // женским голосом за парня говорим ниже
    const clean = prepare(text);
    if (!/[а-яёa-z0-9]/i.test(clean)) return done?.();
    const parts = chunks(clean);
    const end = () => { if (my !== token) return; token++; clearTimeout(watchdog); done?.(); };
    parts.forEach((part, k) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = 'ru-RU';
      if (voice) u.voice = voice;
      u.pitch = Math.max(.1, Math.min(2, c.pitch * t.pitch * shift));
      u.rate = Math.max(.5, Math.min(1.8, c.rate * t.rate * opt.rate));
      u.volume = Math.max(0, Math.min(1, opt.volume * (role === 'liza' ? 1 : t.vol)));   // Лизу не приглушаем даже шёпотом
      if (k === parts.length - 1) { u.onend = end; u.onerror = end; }
      live.push(u);            // держим ссылку, иначе событие onend может потеряться
      synth.speak(u);
    });
    watchdog = setTimeout(end, 4000 + clean.length * 120);
  }

  return { CAST, speak, stop, refresh, prepare, supported:!!synth, list:() => { refresh(); return voices; } };
})();
