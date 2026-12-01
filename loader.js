/* Экран загрузки: до начала игры скачивает все картинки, музыку, звуки и шрифты. */
'use strict';
const ASSETS = [
"assets/backgrounds/artemy_type.jpg",
"assets/backgrounds/bees.jpg",
"assets/backgrounds/board_corr.jpg",
"assets/backgrounds/buffet.jpg",
"assets/backgrounds/cg_bag.jpg",
"assets/backgrounds/cg_desk.jpg",
"assets/backgrounds/cg_laptop.jpg",
"assets/backgrounds/cg_stand.jpg",
"assets/backgrounds/cg_top.jpg",
"assets/backgrounds/chat.jpg",
"assets/backgrounds/class_door.jpg",
"assets/backgrounds/classroom.jpg",
"assets/backgrounds/corr_dark.jpg",
"assets/backgrounds/courtyard.jpg",
"assets/backgrounds/door.jpg",
"assets/backgrounds/guard_back.jpg",
"assets/backgrounds/hall_dark.jpg",
"assets/backgrounds/liza_fear.jpg",
"assets/backgrounds/menu_bag.jpg",
"assets/backgrounds/office.jpg",
"assets/backgrounds/pan_wide.jpg",
"assets/backgrounds/pout.jpg",
"assets/backgrounds/pres1.jpg",
"assets/backgrounds/pres2.jpg",
"assets/backgrounds/pres_win.jpg",
"assets/backgrounds/ruins.jpg",
"assets/backgrounds/ruins_class.jpg",
"assets/backgrounds/scream_face.jpg",
"assets/backgrounds/scream_guard.jpg",
"assets/backgrounds/shamil_phone.jpg",
"assets/backgrounds/sleep_liza.jpg",
"assets/backgrounds/sniff.jpg",
"assets/backgrounds/stairs.jpg",
"assets/backgrounds/stand_day.jpg",
"assets/backgrounds/statue.jpg",
"assets/backgrounds/tie_bag.jpg",
"assets/backgrounds/title.jpg",
"assets/backgrounds/vending.jpg",
"assets/backgrounds/vpn_poster.jpg",
"assets/backgrounds/wall_corr.jpg",
"assets/backgrounds/wardrobe.jpg",
"assets/backgrounds/window_stuck.jpg",
"assets/characters/alexey_norm.png",
"assets/characters/alexey_scared.png",
"assets/characters/alexey_sit.png",
"assets/characters/alexey_smirk.png",
"assets/characters/artemy_dictator.png",
"assets/characters/artemy_mask.png",
"assets/characters/artemy_norm.png",
"assets/characters/artemy_point.png",
"assets/characters/artemy_terminal.png",
"assets/characters/guard_norm.png",
"assets/characters/hand.png",
"assets/characters/liza_chips.png",
"assets/characters/liza_hold.png",
"assets/characters/liza_norm.png",
"assets/characters/liza_scared.png",
"assets/characters/shamil_mop.png",
"assets/characters/shamil_norm.png",
"assets/characters/shamil_scared.png",
"assets/characters/shamil_sleep.png",
"assets/characters/shamil_swing.png",
"assets/characters/teacher_norm.png",
"assets/characters/zhanna_bag.png",
"assets/characters/zhanna_norm.png",
"assets/fonts/Bitter-Italic.ttf",
"assets/fonts/Bitter.ttf",
"assets/fonts/Inter-Bold.otf",
"assets/fonts/Inter-Medium.otf",
"assets/music/ad.mp3",
"assets/music/calm.mp3",
"assets/music/dark.mp3",
"assets/music/fanfare.mp3",
"assets/music/tension.mp3",
"assets/music/warm.mp3",
"assets/sounds/bee.mp3",
"assets/sounds/bell.mp3",
"assets/sounds/birds.mp3",
"assets/sounds/bonk.mp3",
"assets/sounds/buzz.mp3",
"assets/sounds/cash.mp3",
"assets/sounds/chew.mp3",
"assets/sounds/chime.mp3",
"assets/sounds/click.mp3",
"assets/sounds/crack.mp3",
"assets/sounds/crackle.mp3",
"assets/sounds/crash.mp3",
"assets/sounds/door.mp3",
"assets/sounds/fail.mp3",
"assets/sounds/flick.mp3",
"assets/sounds/fly.mp3",
"assets/sounds/gas.mp3",
"assets/sounds/glitch.mp3",
"assets/sounds/groan1.mp3",
"assets/sounds/groan2.mp3",
"assets/sounds/groan3.mp3",
"assets/sounds/heart.mp3",
"assets/sounds/hum.mp3",
"assets/sounds/impact.mp3",
"assets/sounds/knock.mp3",
"assets/sounds/laugh.mp3",
"assets/sounds/moan.mp3",
"assets/sounds/pickup.mp3",
"assets/sounds/poweroff.mp3",
"assets/sounds/remember.mp3",
"assets/sounds/riser.mp3",
"assets/sounds/run.mp3",
"assets/sounds/rustle.mp3",
"assets/sounds/scream.mp3",
"assets/sounds/scream2.mp3",
"assets/sounds/shot.mp3",
"assets/sounds/shutter.mp3",
"assets/sounds/slide.mp3",
"assets/sounds/sneeze.mp3",
"assets/sounds/static.mp3",
"assets/sounds/steps.mp3",
"assets/sounds/success.mp3",
"assets/sounds/tick.mp3",
"assets/sounds/typing.mp3",
"assets/sounds/wheeze.mp3",
"assets/sounds/whoosh.mp3",
"assets/sounds/win.mp3",
"assets/sounds/wind.mp3",
"assets/sounds/window.mp3"
];
const HAS_RECORDS = ASSETS.some(f => f.startsWith('assets/voice/'));
const CACHE = {};                       // путь → уже скачанная копия звука
const keep = [];                        // держим картинки в памяти
const asset = path => CACHE[path] || path;
let ready = false;

(() => {
  const splash = document.querySelector('#splash');
  const text = splash.querySelector('span'), hint = splash.querySelector('small');
  const bar = splash.querySelector('.load i');
  const web = location.protocol.startsWith('http');
  let done = 0;

  function one(path) {
    if (/\.(jpg|png)$/i.test(path)) return new Promise(ok => {
      const img = new Image(); keep.push(img);
      img.onload = img.onerror = ok; img.src = path;
    });
    if (!web) return Promise.resolve();  // с диска всё и так открывается мгновенно
    return fetch(path).then(r => r.ok ? r.blob() : null).then(blob => {
      if (blob && /\.(mp3|m4a|wav)$/i.test(path)) CACHE[path] = URL.createObjectURL(blob);
    });
  }
  function step() {
    done++;
    const percent = Math.round(done / ASSETS.length * 100);
    bar.style.width = percent + '%';
    text.textContent = `Загрузка… ${percent}%`;
    hint.textContent = `${done} из ${ASSETS.length} файлов`;
    if (done < ASSETS.length) return;
    ready = true;
    splash.classList.add('ready');
    text.textContent = 'Нажмите, чтобы начать';
    hint.textContent = 'Лучше со звуком и на весь экран';
  }
  const queue = [...ASSETS];
  async function worker() {
    while (queue.length) {
      const path = queue.shift();
      // один зависший файл не должен останавливать всю загрузку
      await Promise.race([one(path).catch(() => {}), new Promise(ok => setTimeout(ok, 30000))]);
      step();
    }
  }
  for (let k = 0; k < 6; k++) worker();
})();
