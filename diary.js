import {todayKey} from './store.js';
import {affectsJournal, blankForm, forgetForm, journalHistory, keepForm, recoverForm, saveForm} from './diary-store.js';

const historyDate = new Intl.DateTimeFormat('ru', {day: 'numeric', month: 'long', year: 'numeric'});

export function initDiary() {
  const editor = document.querySelector('#diary-editor');
  const history = document.querySelector('#diary-history');
  editor.innerHTML = `
    <form>
      <div class="editor-head">
        <h2 tabindex="-1">Запись дня</h2>
        <input type="date" class="diary-date" aria-label="Дата записи" required>
      </div>
      <div class="diary-fields">
        <label><span>Первая фраза</span><textarea name="first" rows="2" placeholder="Что сегодня произошло?"></textarea></label>
        <label><span>Вторая фраза</span><textarea name="second" rows="2" placeholder="Какая деталь тебе запомнилась?"></textarea></label>
      </div>
      <div class="diary-status">
        <button type="submit" class="primary-button">Сохранить</button>
        <button type="button" class="quiet-button" data-cancel hidden>Отменить правку</button>
        <span class="save-state" role="status"></span>
      </div>
    </form>`;
  history.innerHTML = `
    <div class="history-head"><h2>Мои записи</h2></div>
    <p class="history-empty" data-empty></p>
    <div class="entry-list"></div>
    <button type="button" class="quiet-button" data-more hidden>Показать ещё</button>
    <button type="button" class="quiet-button" data-retry hidden>Повторить</button>`;

  const formElement = editor.querySelector('form');
  const date = editor.querySelector('[type=date]');
  const fields = [...editor.querySelectorAll('textarea')];
  const submit = editor.querySelector('[type=submit]');
  const cancel = editor.querySelector('[data-cancel]');
  const status = editor.querySelector('[role=status]');
  const list = history.querySelector('.entry-list');
  const empty = history.querySelector('[data-empty]');
  const more = history.querySelector('[data-more]');
  const retry = history.querySelector('[data-retry]');
  let form = blankForm();
  let shown = 7;
  let saving = false;
  let lastToday = todayKey();

  function message(text, failed = false) {
    status.textContent = text;
    status.classList.toggle('is-error', failed);
  }

  function hasText() {
    return Boolean(form.first.trim() || form.second.trim());
  }

  function renderEditor() {
    date.max = todayKey();
    date.value = form.date;
    for (const field of fields) field.value = form[field.name];
    editor.querySelector('h2').textContent = form.base ? 'Изменить запись' : 'Запись дня';
    cancel.hidden = !form.base;
    submit.disabled = !hasText();
  }

  function edit(entry) {
    if (saving) return;
    if (form.base?.id === entry.id) { fields[0].focus(); return; }
    if (hasText() || form.base) {
      message('Сначала сохрани запись, которая открыта в полях.');
    } else {
      form = blankForm(entry.date, entry);
      renderEditor();
      message('');
    }
    editor.scrollIntoView({block: 'start'});
    editor.querySelector('h2').focus({preventScroll: true});
  }

  function showHistory() {
    let rows;
    try {
      rows = journalHistory();
    } catch {
      empty.textContent = 'Не удалось прочитать список записей.';
      empty.hidden = false;
      retry.hidden = false;
      return;
    }
    const items = rows.slice(0, shown).map(entry => {
      const row = document.createElement('article');
      row.className = 'entry-item';
      row.dataset.day = entry.date;
      const time = document.createElement('time');
      time.dateTime = entry.date;
      time.textContent = historyDate.format(new Date(entry.date + 'T12:00:00'));
      row.append(time);
      for (const text of [entry.first, entry.second]) {
        if (!text.trim()) continue;
        const phrase = document.createElement('p');
        phrase.className = 'diary-phrase';
        phrase.textContent = text;
        row.append(phrase);
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quiet-button entry-edit';
      button.textContent = 'Изменить';
      button.addEventListener('click', () => edit(entry));
      row.append(button);
      return row;
    });
    list.replaceChildren(...items);
    empty.textContent = 'Здесь появятся твои сохранённые записи.';
    empty.hidden = rows.length > 0;
    more.hidden = rows.length <= shown;
    retry.hidden = true;
  }

  function warnIfUnsaved(event) {
    event.preventDefault();
    event.returnValue = '';
  }

  function holdDraft() {
    const previous = {...form};
    form.date = date.value;
    for (const field of fields) form[field.name] = field.value;
    submit.disabled = !hasText();
    try {
      keepForm(form, previous);
      window.removeEventListener('beforeunload', warnIfUnsaved);
      message('');
    } catch {
      window.addEventListener('beforeunload', warnIfUnsaved);
      message('Черновик пока только в полях. Попробуй нажать «Сохранить».', true);
    }
  }

  function clearEditor(text) {
    const selected = form.date;
    form = blankForm(selected || todayKey());
    window.removeEventListener('beforeunload', warnIfUnsaved);
    renderEditor();
    message(text);
  }

  formElement.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || !hasText() || !formElement.reportValidity()) return;
    saving = true;
    formElement.setAttribute('aria-busy', 'true');
    for (const control of formElement.elements) control.disabled = true;
    try {
      const result = await saveForm(form);
      // The archive write is final. A stale draft left by failed cleanup is ignored on recovery.
      try { forgetForm(form); } catch { /* The archive takes precedence. */ }
      clearEditor(result.copy ? 'Твоя версия сохранена отдельной записью.' : 'Сохранено в «Моих записях».');
      showHistory();
    } catch {
      message('Не удалось сохранить. Текст остался в полях. Попробуй ещё раз.', true);
    } finally {
      saving = false;
      formElement.removeAttribute('aria-busy');
      for (const control of formElement.elements) control.disabled = false;
      submit.disabled = !hasText();
    }
  });

  for (const field of fields) field.addEventListener('input', holdDraft);
  date.addEventListener('change', holdDraft);
  cancel.addEventListener('click', () => {
    if (saving || !form.base) return;
    const changed = ['date', 'first', 'second'].some(key => form[key] !== form.base[key]);
    if (changed && !window.confirm('Отменить изменения этой записи?')) return;
    try {
      forgetForm(form);
      clearEditor('');
    } catch {
      message('Не удалось закрыть черновик. Попробуй ещё раз.', true);
    }
  });
  more.addEventListener('click', () => { shown += 7; showHistory(); });
  retry.addEventListener('click', showHistory);
  window.addEventListener('storage', event => { if (affectsJournal(event.key)) showHistory(); });
  function resume() {
    if (document.hidden) return;
    const now = todayKey();
    date.max = now;
    if (form.date === lastToday && lastToday !== now && !hasText() && !form.base) {
      form.date = date.value = now;
    }
    lastToday = now;
    showHistory();
  }
  window.addEventListener('pageshow', resume);
  document.addEventListener('visibilitychange', resume);
  try {
    form = recoverForm() || form;
  } catch {
    message('Не удалось прочитать незавершённую запись на устройстве.', true);
  }
  renderEditor();
  showHistory();
}
