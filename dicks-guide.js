import {dicksBook, rawlingBook} from './practice-books.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function initDicksGuide() {
  initPracticeGuide(document.querySelector('#dicks-guide'), dicksBook);
}

export function initRawlingGuide() {
  initPracticeGuide(document.querySelector('#rawling-guide'), rawlingBook);
}

function initPracticeGuide(guide, book) {
  const {lessons, progressPrefix} = book;
  const bookPath = '#books/' + book.view;
  const header = element('header', 'practice-hero');
  const author = element('p', 'practice-author', book.author);
  const title = element('h1', '', book.title);
  title.id = guide.getAttribute('aria-labelledby');
  title.tabIndex = -1;
  const progress = element('p', 'practice-progress');
  progress.setAttribute('role', 'status');
  const feedback = element('p', 'practice-feedback');
  feedback.setAttribute('role', 'status');
  header.append(author, title, progress, feedback);
  guide.replaceChildren(header);

  const cards = new Map();
  const unfinishedWrites = new Set();
  let unavailable = false;

  function updateProgress() {
    let count = 0;
    for (const {toggle, mark} of cards.values()) {
      mark.hidden = !toggle.checked;
      if (toggle.checked) count++;
    }
    progress.textContent = 'Опробовано ' + count + ' из ' + lessons.length;
    feedback.hidden = !unavailable && !unfinishedWrites.size;
    feedback.textContent = feedback.hidden ? '' : 'Хранилище недоступно. Новые отметки пока видны только в этом окне.';
  }

  for (const stage of new Set(lessons.map(lesson => lesson.stage))) {
    const section = element('section', 'practice-stage');
    section.append(element('h2', '', stage));
    guide.append(section);

    for (const lesson of lessons.filter(item => item.stage === stage)) {
      const card = element('details', 'practice-card');
      card.dataset.slug = lesson.slug;
      const summary = element('summary');
      const mark = element('span', 'practice-done', 'Попробовала');
      summary.append(element('span', 'practice-card-title', lesson.title), mark);

      const content = element('div', 'practice-card-content');
      const source = element('a', 'practice-source', lesson.source);
      source.href = lesson.url;
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      const apply = element('a', 'primary-button', 'Применить в черновике');
      apply.href = '#drafts/practice/' + lesson.slug;
      const check = element('label', 'practice-check');
      const toggle = element('input');
      toggle.type = 'checkbox';
      check.append(toggle, element('span', '', 'Попробовала'));
      const actions = element('div', 'practice-actions');
      actions.append(apply, check);
      content.append(element('small', 'practice-chapter', lesson.chapter), element('p', '', lesson.body));
      if (lesson.example) {
        const example = element('p', 'practice-example');
        example.append(element('strong', '', 'Пример. '), lesson.example);
        content.append(example);
      }
      content.append(source, element('p', 'practice-question', lesson.prompt), actions);
      card.append(summary, content);
      section.append(card);
      cards.set(lesson.slug, {card, summary, mark, toggle});
      toggle.addEventListener('change', () => {
        try {
          const key = progressPrefix + lesson.slug;
          if (toggle.checked) localStorage.setItem(key, '1');
          else localStorage.removeItem(key);
          unfinishedWrites.delete(lesson.slug);
        } catch {
          unfinishedWrites.add(lesson.slug);
        }
        syncProgress();
      });
    }
  }

  function syncProgress() {
    try {
      for (const [slug, {toggle}] of cards) {
        if (!unfinishedWrites.has(slug)) toggle.checked = localStorage.getItem(progressPrefix + slug) === '1';
      }
      unavailable = false;
    } catch {
      unavailable = true;
    }
    updateProgress();
  }

  function openRequestedCard() {
    const [tab, view, slug] = location.hash.slice(1).split('/');
    if (tab !== 'books' || view !== book.view) return;
    const requested = cards.get(slug);
    if (requested) {
      requested.card.open = true;
      requestAnimationFrame(() => {
        if (location.hash !== bookPath + '/' + slug) return;
        requested.summary.focus({preventScroll: true});
        requested.card.scrollIntoView({block: 'start'});
      });
    }
  }
  window.addEventListener('storage', event => {
    if (event.key === null || event.key.startsWith(progressPrefix)) syncProgress();
  });
  window.addEventListener('zametila-route', openRequestedCard);
  syncProgress();
  openRequestedCard();
}
