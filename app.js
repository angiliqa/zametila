import {initDiary} from './diary.js';
import {initIdeas} from './ideas.js';
import {initDrafts} from './drafts.js';
import {initBookNotes} from './book-notes.js';
import {initDicksGuide, initRawlingGuide} from './dicks-guide.js';
import {initPostFonts} from './post-fonts.js';

const links = [...document.querySelectorAll('[data-tab]')];
const titles = {diary: 'Дневник', ideas: 'Слова', drafts: 'Черновики', books: 'Из книг'};
function showTab() {
  const hash = location.hash.slice(1).split('/')[0];
  const selected = Object.hasOwn(titles, hash) ? hash : 'diary';
  for (const id of Object.keys(titles)) document.getElementById(id).hidden = id !== selected;
  for (const link of links) {
    if (link.dataset.tab === selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = (location.hash === '#books/fonts' ? 'Шрифты для постов' : titles[selected]) + ' · Заметила';
  window.dispatchEvent(new Event('zametila-route'));
}
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  document.getElementById('content').focus();
});
window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  showTab();
});
showTab();
for (const init of [initDiary, initIdeas, initDrafts, initDicksGuide, initRawlingGuide, initBookNotes, initPostFonts]) {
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
