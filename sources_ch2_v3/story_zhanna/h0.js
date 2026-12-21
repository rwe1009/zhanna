/* Бета-сценарий второй главы. Для фонов без картинки на чёрном экране пишется, что там будет (BGTEXT); готовые лежат в assets/c2 (список CH2IMG).
   Дополнительно к полям первой главы:
   add: {шкала: +/-число}, hold:.05 — тихо меняет скрытую шкалу · clear: [флаги] — сбросить флаги
   choice-варианты: [текст, метка, флаг, условие, заметка, подсказка для беты]
   условия (if / вариант выбора): флаг, !флаг, шкала>=3, a&&b, a||b */
window.CH2 = true;
const NAMES = {
  alexey: ['Лёша', '#7cc4ff'], think: ['Лёша · мысли', '#7cc4ff'], shamil: ['Шамиль', '#b9d2a0'],
  liza: ['Лиза', '#f0c48a'], zhanna: ['Жанна', '#ff9fb2'], artemy: ['Артемий', '#cfd3da'],
  teacher: ['Преподаватель', '#d9c7a0'], student: ['Студент', '#b8b8c8'], guard: ['Охранник', '#8fe07a'],
  artem: ['Фуст', '#ffb347'], stranger: ['Незнакомец', '#cfd3da'], mikhalych: ['Михалыч', '#9cb7d6'], zina: ['Зина', '#e3a6c4'], rita: ['Рита', '#8fd6ae'],
  mom: ['Голос мамы', '#d8c8b0'], speaker: ['Динамик', '#c9c9c9'], baba: ['Бабуля', '#d8c8b0']
};
const L = 'left', C = 'center', R = 'right', ML = 'ml', MR = 'mr';
const g3 = (a = 'norm', s = 'norm', z = 'norm') => [['shamil:' + s, L], ['alexey:' + a, C], ['liza:' + z, R]];
const g4 = (a = 'norm', s = 'norm', z = 'norm', t = 'norm') => [['shamil:' + s, L], ['alexey:' + a, ML], ['liza:' + z, MR], ['artem:' + t, R]];
const mk = w => (t, x) => Object.assign({ w, t }, x);
const AL = mk('alexey'), SH = mk('shamil'), LI = mk('liza'), AR = mk('artem'), ZH = mk('zhanna'),
      MI = mk('mikhalych'), ZI = mk('zina'), RI = mk('rita'), TH = mk('think'), ST = mk('stranger');
const N = (t, x) => Object.assign({ t }, x);
const H = (sec, x) => Object.assign({ hold: sec }, x);
const ADD = (o, x) => Object.assign({ add: o, hold: .05 }, x);
const GO = (label, cond) => cond ? { jump: true, goto: label, if: cond } : { jump: true, goto: label };

// что будет на фоне (пишется на чёрном экране и в подписи слева внизу)
