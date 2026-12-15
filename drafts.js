import {listEntries, newIdeaId, readEntry, writeFields} from './store.js';
import {dicksBook, rawlingBook} from './practice-books.js';

const practices = new Map();
for (const book of [dicksBook, rawlingBook]) {
  for (const lesson of book.lessons) {
    practices.set(lesson.slug, {...lesson, bookView: book.view});
  }
}

const formats = {
  shoot: {label: 'Идея съёмки', filter: 'Съёмки', prompt: 'Какой кадр или сцену хочется снять?'},
  text: {label: 'Идея текста', filter: 'Тексты', prompt: 'О чём хочется написать?'},
  hook: {label: 'Хук', filter: 'Хуки', prompt: 'С какой фразы может начаться заголовок или ролик?'}
};

export function initDrafts() {
  const editor = document.querySelector('#drafts-editor');
  const history = document.querySelector('#drafts-history');

  editor.innerHTML = `
    <div class="editor-head">
      <h2 tabindex="-1">Мой черновик</h2>
      <button type="button" class="quiet-button" data-new>Новый черновик</button>
    </div>
    <aside class="moment-prompt" data-practice aria-labelledby="draft-practice-title" hidden>
      <p id="draft-practice-title" data-practice-title></p>
      <p id="draft-practice-prompt" data-practice-prompt></p>
      <div class="draft-practice-actions">
        <button type="button" class="quiet-button" data-pick-draft hidden>Выбрать черновик</button>
        <a data-back-to-practice>К упражнению</a>
      </div>
    </aside>
    <fieldset class="draft-types">
      <legend>Тип черновика</legend>
      <div class="draft-type-options"></div>
    </fieldset>
    <label class="draft-body"><span>Заметка</span><textarea rows="5"></textarea></label>
    <div class="editor-status">
      <p class="save-state" role="status"></p>
      <button type="button" class="quiet-button" data-retry hidden>Повторить сохранение</button>
    </div>`;
  history.innerHTML = `
    <div class="history-head"><h2 tabindex="-1">Мои черновики</h2></div>
    <div class="draft-filters" role="group" aria-label="Фильтр черновиков"></div>
    <div data-error hidden>
      <p class="muted" role="alert">Не удалось открыть список черновиков.</p>
      <button type="button" class="quiet-button" data-refresh>Попробовать ещё раз</button>
    </div>
    <p class="muted" data-empty></p>
    <ul class="entry-list"></ul>
    <button type="button" class="quiet-button" data-more hidden>Показать ещё</button>`;

  const body = editor.querySelector('textarea');
  const practicePanel = editor.querySelector('[data-practice]');
  const pickDraft = practicePanel.querySelector('[data-pick-draft]');
  const options = editor.querySelector('.draft-type-options');
  const status = editor.querySelector('.save-state');
  const retry = editor.querySelector('[data-retry]');
  const filters = history.querySelector('.draft-filters');
  const error = history.querySelector('[data-error]');
  const empty = history.querySelector('[data-empty]');
  const more = history.querySelector('[data-more]');
  const list = history.querySelector('.entry-list');

  let activeId = newIdeaId();
  let activeKind = 'shoot';
  let filter = 'all';
  let entries = new Map();
  let shown = 10;
  let pending = {};
  let practice = null;
  const practiceSelections = new Map();

  function selectedPracticeDraft(slug) {
    if (practiceSelections.has(slug)) return practiceSelections.get(slug);
    try { return sessionStorage.getItem('zametila.practice-draft.v1/' + slug); }
    catch { return null; }
  }

  function rememberPracticeDraft(id) {
    if (!practice || practiceSelections.get(practice.slug) === id) return;
    practiceSelections.set(practice.slug, id);
    const key = 'zametila.practice-draft.v1/' + practice.slug;
    try {
      if (id) sessionStorage.setItem(key, id);
      else sessionStorage.removeItem(key);
    } catch { /* The current tab can still remember the selection in memory. */ }
  }

  for (const [kind, {label}] of Object.entries(formats)) {
    const option = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'draft-kind';
    radio.value = kind;
    const caption = document.createElement('span');
    caption.textContent = label;
    option.append(radio, caption);
    options.append(option);
  }
  for (const kind of ['all', ...Object.keys(formats)]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.filter = kind;
    button.textContent = kind === 'all' ? 'Все' : formats[kind].filter;
    filters.append(button);
  }

  function chooseKind(kind) {
    activeKind = Object.hasOwn(formats, kind) ? kind : 'shoot';
    options.querySelector('input[value="' + activeKind + '"]').checked = true;
    body.placeholder = formats[activeKind].prompt;
  }

  function setStatus(message, failed = false) {
    if (status.textContent !== message) status.textContent = message;
    status.classList.toggle('is-error', failed);
    retry.hidden = !failed;
  }

  function renderHistory() {
    pickDraft.hidden = entries.size === 0;
    for (const button of filters.children) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    }
    const items = [...entries.values()].filter(entry => filter === 'all' || entry.kind === filter);
    items.sort((a, b) => b.id.localeCompare(a.id));
    const visible = items.slice(0, shown).map(entry => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'entry-item';
      button.dataset.id = entry.id;
      if (entry.id === activeId) button.setAttribute('aria-current', 'true');
      const title = document.createElement('strong');
      const firstLine = entry.body.trimStart().split(/\r?\n/, 1)[0].trim();
      title.textContent = firstLine.length > 100 ? firstLine.slice(0, 100) + '…' : firstLine;
      const label = document.createElement('small');
      label.textContent = (formats[entry.kind] || formats.shoot).label;
      button.append(title, label);
      row.append(button);
      return row;
    });
    list.replaceChildren(...visible);
    empty.textContent = entries.size ? 'Черновиков этого типа пока нет.' : 'Здесь появятся твои черновики.';
    empty.hidden = items.length > 0 || !error.hidden;
    more.hidden = items.length <= shown;
  }

  function refreshHistory() {
    try {
      entries = new Map(listEntries('drafts').map(entry => [entry.id, entry]));
      error.hidden = true;
      renderHistory();
      return true;
    } catch {
      error.hidden = false;
      empty.hidden = true;
      return false;
    }
  }

  function protectDraft(event) {
    event.preventDefault();
    event.returnValue = '';
  }

  function save() {
    if (!Object.keys(pending).length) return true;
    let entry;
    try {
      entry = writeFields('drafts', activeId, pending);
    } catch {
      setStatus('Не удалось сохранить. Заметка осталась в поле.', true);
      window.addEventListener('beforeunload', protectDraft);
      return false;
    }
    pending = {};
    window.removeEventListener('beforeunload', protectDraft);
    if (entry) entries.set(activeId, entry);
    else entries.delete(activeId);
    rememberPracticeDraft(entry?.id ?? null);
    setStatus(entry ? 'Сохранено на этом устройстве' : 'Черновик пуст');
    renderHistory();
    return true;
  }

  function open(entry) {
    activeId = entry?.id ?? newIdeaId();
    body.value = entry?.body ?? '';
    chooseKind(entry?.kind ?? practice?.kind ?? filter);
    setStatus(entry ? 'Сохранено на этом устройстве' : 'Сохраняется при вводе');
    renderHistory();
  }

  body.addEventListener('input', () => {
    pending.body = body.value;
    if (!entries.has(activeId) && body.value.trim()) pending.kind = activeKind;
    save();
  });
  options.addEventListener('change', event => {
    chooseKind(event.target.value);
    if (body.value.trim() || Object.keys(pending).length) {
      pending.kind = activeKind;
      save();
    }
  });
  editor.querySelector('[data-new]').addEventListener('click', () => {
    if (!save()) return;
    rememberPracticeDraft(null);
    open(null);
    body.focus();
  });
  pickDraft.addEventListener('click', () => {
    filter = 'all';
    renderHistory();
    history.querySelector('h2').focus({preventScroll: true});
    history.scrollIntoView({block: 'start'});
  });
  retry.addEventListener('click', save);
  filters.addEventListener('click', event => {
    const button = event.target.closest('button[data-filter]');
    if (!button) return;
    filter = button.dataset.filter;
    shown = 10;
    if (!entries.has(activeId) && !body.value.trim() && filter !== 'all') chooseKind(filter);
    renderHistory();
  });
  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-id]');
    if (!button || !save()) return;
    try {
      const entry = readEntry('drafts', button.dataset.id);
      if (!entry) { refreshHistory(); return; }
      open(entry);
      rememberPracticeDraft(entry.id);
      editor.querySelector('h2').focus();
    } catch {
      error.hidden = false;
    }
  });
  more.addEventListener('click', () => { shown += 10; renderHistory(); });
  history.querySelector('[data-refresh]').addEventListener('click', refreshHistory);
  window.addEventListener('zametila-storage', event => {
    const {kind, id} = event.detail;
    if (kind && kind !== 'drafts') return;
    const hadEntry = entries.has(activeId);
    if (!refreshHistory() || (id && id !== activeId)) return;
    const latest = entries.get(activeId);
    if (!latest && !hadEntry) return;
    if (!Object.hasOwn(pending, 'body') && body.value !== (latest?.body ?? '')) body.value = latest?.body ?? '';
    if (latest && !Object.hasOwn(pending, 'kind')) chooseKind(latest.kind);
    if (!Object.keys(pending).length) setStatus(latest ? 'Сохранено на этом устройстве' : 'Черновик пуст');
  });

  function showPractice() {
    const [tab, view, slug] = location.hash.slice(1).split('/');
    if (tab !== 'drafts') return;
    const next = view === 'practice' ? practices.get(slug) : null;
    if ((next ?? null) === practice) return;
    if (next && !save()) {
      location.replace(practice ? '#drafts/practice/' + practice.slug : '#drafts');
      return;
    }
    practice = next ?? null;
    practicePanel.hidden = !practice;
    if (!practice) {
      body.removeAttribute('aria-describedby');
      return;
    }
    practicePanel.querySelector('[data-practice-title]').textContent = practice.title;
    practicePanel.querySelector('[data-practice-prompt]').textContent = practice.prompt;
    const back = practicePanel.querySelector('[data-back-to-practice]');
    back.href = '#books/' + practice.bookView + '/' + practice.slug;
    back.textContent = practice.bookView === dicksBook.view ? 'К приёму' : 'К упражнению';
    body.setAttribute('aria-describedby', 'draft-practice-prompt');
    filter = 'all';
    shown = 10;
    open(entries.get(selectedPracticeDraft(practice.slug)));
  }

  refreshHistory();
  open(entries.values().next().value);
  window.addEventListener('zametila-route', showPractice);
  showPractice();
}
