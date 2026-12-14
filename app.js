import {initDiary} from './diary.js';
import {initIdeas} from './ideas.js';

const links = [...document.querySelectorAll('[data-tab]')];
const screens = ['diary', 'ideas'];
function showTab() {
  const selected = location.hash === '#ideas' ? 'ideas' : 'diary';
  for (const id of screens) document.getElementById(id).hidden = id !== selected;
  for (const link of links) {
    if (link.dataset.tab === selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = (selected === 'ideas' ? 'Идеи' : 'Дневник') + ' · Заметила';
}
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  document.getElementById('content').focus();
});
window.addEventListener('hashchange', () => {
  showTab();
  window.scrollTo(0, 0);
});
showTab();
for (const init of [initDiary, initIdeas]) {
  try {
    init();
  } catch (error) {
    const message = document.getElementById('app-message');
    message.hidden = false;
    message.textContent = error.message || 'Не удалось открыть записи. Попробуй ещё раз.';
  }
}
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    const message = document.getElementById('app-message');
    if (!message.textContent.trim()) {
      message.hidden = false;
      message.textContent = 'Для первого запуска без сети открой приложение ещё раз с интернетом.';
    }
  });
}
