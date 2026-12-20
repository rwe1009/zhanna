'use strict';
(() => {
  const menu = document.querySelector('#menu');
  const box = menu?.querySelector('.menuBox');
  if (!box) return;
  const descriptions = {
    start: ['НОВЫЙ СЕАНС', 'Начать историю с первой сцены.'],
    continue: ['ПРОДОЛЖЕНИЕ', 'Открыть последнее сохранение.'],
    load: ['АРХИВ', 'Выбрать сохранённый сеанс.'],
    settings: ['ПАРАМЕТРЫ', 'Настроить звук, текст и управление.'],
    code: ['ДОСТУП', 'Ввести код доступа.'],
    full: ['ЭКРАН', 'Переключить полноэкранный режим.']
  };
  const detail = document.createElement('aside');
  detail.className = 'terminal-detail';
  const heading = document.createElement('b');
  const meter = document.createElement('div');
  meter.className = 'terminal-meter';
  meter.setAttribute('aria-hidden', 'true');
  const description = document.createElement('div');
  detail.append(heading, meter, description);
  box.append(detail);
  const buttons = [...box.querySelectorAll('button[data-act]')];
  function select(button) {
    const info = descriptions[button.dataset.act];
    if (!info) return;
    heading.textContent = info[0];
    description.textContent = info[1];
  }
  buttons.forEach(button => {
    button.addEventListener('pointerenter', () => select(button));
    button.addEventListener('focus', () => select(button));
  });
  menu.addEventListener('keydown', event => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const available = buttons.filter(b => !b.disabled && !b.hidden && getComputedStyle(b).display !== 'none');
    if (!available.length) return;
    event.preventDefault();
    const current = available.indexOf(document.activeElement);
    const next = current < 0 ? 0 : (current + (event.key === 'ArrowDown' ? 1 : -1) + available.length) % available.length;
    available[next].focus();
  });
  if (buttons[0]) select(buttons[0]);
})();
