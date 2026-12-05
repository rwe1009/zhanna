'use strict';
/* Кнопка «Ввести код» в главном меню: открывает закрытую версию по коду. */
ACTIONS.code = () => {
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  if (window.BETA) {
    const b = openModal('Ранний доступ');
    b.append(mk('p', 'line', 'Ранний доступ включён. Сейчас вы играете в закрытую версию.'));
    const out = mk('button', 'big', 'Выйти из раннего доступа');
    out.onclick = () => { try { localStorage.removeItem(Early.KEY); } catch {} location.reload(); };
    b.append(out); return;
  }
  const b = openModal('Введите код');
  b.append(mk('p', 'line', 'Код раннего доступа вам должен был прислать автор игры.'));
  const input = mk('input'); input.type = 'text'; input.placeholder = 'XXXXX-XXXXX'; input.maxLength = 20;
  input.autocomplete = 'off'; input.autocapitalize = 'characters'; input.spellcheck = false;
  const msg = mk('p', 'line', ''); msg.style.color = '#ff8a7a';
  const go = mk('button', 'big', 'Открыть');
  go.onclick = async () => {
    if (go.disabled) return;
    go.disabled = true; msg.textContent = 'Проверяю…'; msg.style.color = '';
    let ok = false;
    try { ok = !!(await Early.open(input.value)); }
    catch { msg.style.color = '#ff8a7a'; msg.textContent = 'Не удалось проверить код. Нужен интернет и сайт по https.'; go.disabled = false; return; }
    if (!ok) { msg.style.color = '#ff8a7a'; msg.textContent = 'Код не подошёл'; go.disabled = false; return; }
    try { localStorage.setItem(Early.KEY, input.value); } catch {}
    msg.textContent = 'Код принят, загружаю…'; location.reload();
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go.click(); });
  b.append(input, go, msg);
  setTimeout(() => input.focus(), 50);
};
if (window.BETA) document.querySelector('#btnCode').textContent = 'Ранний доступ';
