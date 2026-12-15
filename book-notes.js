import {listEntries, newIdeaId, readEntry, writeFields} from './store.js';

const draftKey = 'zametila.book-note-form.v1';
const fields = ['source', 'body'];

export function initBookNotes() {
  const editor = document.querySelector('#book-notes-editor');
  const history = document.querySelector('#book-notes-history');
  editor.innerHTML = `
    <form>
      <div class="editor-head"><h2 tabindex="-1">Новая заметка</h2></div>
      <div class="diary-fields">
        <label><span>Книга или автор · по желанию</span>
          <input type="text" name="source" placeholder="Название книги или имя автора">
        </label>
        <label><span>Мысль или правило</span>
          <textarea name="body" rows="4" required placeholder="Что ты хочешь запомнить или попробовать?"></textarea>
        </label>
      </div>
      <div class="editor-status">
        <button type="submit" class="primary-button">Сохранить</button>
        <button type="button" class="quiet-button" data-cancel hidden>Отмена</button>
        <p class="save-state" role="status"></p>
      </div>
    </form>`;
  history.innerHTML = `
    <div class="history-head"><h2>Мои заметки</h2></div>
    <p class="muted" data-empty>Здесь появятся мысли, которые ты сохранила из книг.</p>
    <div data-error hidden>
      <p class="muted" role="alert">Не удалось открыть список заметок.</p>
      <button type="button" class="quiet-button" data-retry>Повторить</button>
    </div>
    <ul class="entry-list"></ul>
    <button type="button" class="quiet-button" data-more hidden>Показать ещё</button>`;

  const form = editor.querySelector('form');
  const heading = editor.querySelector('h2');
  const status = editor.querySelector('.save-state');
  const cancel = editor.querySelector('[data-cancel]');
  const list = history.querySelector('.entry-list');
  const empty = history.querySelector('[data-empty]');
  const error = history.querySelector('[data-error]');
  const more = history.querySelector('[data-more]');
  let id = newIdeaId();
  let original = null;
  let shown = 10;
  let saving = false;

  function setStatus(message = '', failed = false) {
    status.textContent = message;
    status.classList.toggle('is-error', failed);
  }
  function changes() {
    return Object.fromEntries(fields.filter(key => form.elements[key].value !== (original?.[key] ?? ''))
      .map(key => [key, form.elements[key].value]));
  }
  function beforeUnload(event) {
    event.preventDefault();
    event.returnValue = '';
  }
  function keepDraft() {
    const patch = changes();
    try {
      if (Object.keys(patch).length) sessionStorage.setItem(draftKey, JSON.stringify({id, original, patch}));
      else sessionStorage.removeItem(draftKey);
      window.removeEventListener('beforeunload', beforeUnload);
    } catch {
      if (Object.keys(patch).length) window.addEventListener('beforeunload', beforeUnload);
      else window.removeEventListener('beforeunload', beforeUnload);
    }
  }
  function display(entry, patch = {}) {
    original = entry;
    id = entry?.id ?? newIdeaId();
    for (const key of fields) form.elements[key].value = patch[key] ?? entry?.[key] ?? '';
    form.elements.body.setCustomValidity('');
    heading.textContent = entry ? 'Редактировать заметку' : 'Новая заметка';
    cancel.hidden = !entry;
    setStatus();
  }
  function restoreDraft() {
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey));
      if (!draft || typeof draft.id !== 'string' || !draft.patch ||
          !Object.entries(draft.patch).every(([key, value]) => fields.includes(key) && typeof value === 'string')) return;
      display(draft.original, draft.patch);
      id = draft.id;
      const saved = readEntry('books', id);
      if (saved && fields.every(key => saved[key] === form.elements[key].value)) {
        display(null);
        keepDraft();
      }
    } catch { /* The form also works when session storage is unavailable. */ }
  }
  function refreshHistory() {
    try {
      const entries = listEntries('books');
      const rows = entries.slice(0, shown).map(entry => {
        const row = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'entry-item';
        button.dataset.id = entry.id;
        if (entry.id === original?.id) button.setAttribute('aria-current', 'true');
        const title = document.createElement('strong');
        const preview = entry.body.trim().replace(/\s+/gu, ' ');
        title.textContent = preview.length > 120 ? preview.slice(0, 120) + '…' : preview;
        button.append(title);
        if (entry.source) {
          const label = document.createElement('small');
          label.textContent = entry.source;
          button.append(label);
        }
        row.append(button);
        return row;
      });
      list.replaceChildren(...rows);
      more.hidden = entries.length <= shown;
      empty.hidden = entries.length > 0;
      error.hidden = true;
    } catch {
      error.hidden = false;
      empty.hidden = true;
      more.hidden = true;
    }
  }
  function canLeave() {
    return !Object.keys(changes()).length || window.confirm('Оставить изменения без сохранения?');
  }

  form.addEventListener('input', () => {
    form.elements.body.setCustomValidity('');
    setStatus();
    keepDraft();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    if (!form.elements.body.value.trim()) {
      form.elements.body.setCustomValidity('Запиши мысль или правило.');
      form.elements.body.reportValidity();
      return;
    }
    const patch = changes();
    let message = 'Сохранено в «Мои заметки».';
    function commit() {
      if (Object.keys(patch).length) {
        const latest = readEntry('books', id);
        // Keep both versions when two tabs change the same field of one note.
        const conflict = original
          ? !latest || Object.keys(patch).some(key => latest[key] !== original[key] && latest[key] !== patch[key])
          : latest && fields.some(key => latest[key] !== form.elements[key].value);
        if (conflict) {
          writeFields('books', newIdeaId(), {
            source: form.elements.source.value, body: form.elements.body.value
          });
          message = 'Сохранена отдельная заметка. Исходная запись изменилась в другом окне.';
        } else {
          writeFields('books', id, patch);
        }
      }
    }
    saving = true;
    form.inert = true;
    try {
      if (navigator.locks) await navigator.locks.request('zametila.books.' + id, commit);
      else commit();
    } catch {
      setStatus('Не удалось сохранить. Текст остался в форме. Нажми «Сохранить» ещё раз.', true);
      return;
    } finally {
      saving = false;
      form.inert = false;
    }
    display(null);
    keepDraft();
    shown = 10;
    refreshHistory();
    setStatus(message);
  });
  cancel.addEventListener('click', () => {
    if (!canLeave()) return;
    display(null);
    keepDraft();
    refreshHistory();
  });
  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-id]');
    if (saving || !button || button.dataset.id === original?.id || !canLeave()) return;
    try {
      const entry = readEntry('books', button.dataset.id);
      if (!entry) { refreshHistory(); return; }
      display(entry);
      keepDraft();
      refreshHistory();
      heading.focus();
    } catch {
      error.hidden = false;
    }
  });
  more.addEventListener('click', () => { shown += 10; refreshHistory(); });
  history.querySelector('[data-retry]').addEventListener('click', refreshHistory);
  window.addEventListener('zametila-storage', event => {
    if (event.detail.kind && event.detail.kind !== 'books') return;
    if (!saving && original && !Object.keys(changes()).length) {
      try { display(readEntry('books', id)); } catch { /* Retry is offered in the archive. */ }
    }
    refreshHistory();
  });
  restoreDraft();
  refreshHistory();
}
