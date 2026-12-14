import {listEntries, readEntry, todayKey, writeFields} from './store.js';

const historyDate = new Intl.DateTimeFormat('ru', {day: 'numeric', month: 'long', year: 'numeric'});

export function initDiary() {
  const editor = document.querySelector('#diary-editor');
  const history = document.querySelector('#diary-history');
  editor.innerHTML = `
    <div class="editor-head">
      <h2 tabindex="-1">Запись дня</h2>
      <input type="date" class="diary-date" aria-label="Дата записи" required>
    </div>
    <div class="diary-fields">
      <label><span>Первая фраза</span><textarea name="first" rows="2" placeholder="Что сегодня произошло?"></textarea></label>
      <label><span>Вторая фраза</span><textarea name="second" rows="2" placeholder="Какая деталь тебе запомнилась?"></textarea></label>
    </div>
    <div class="diary-status">
      <span class="save-state" role="status"></span>
      <button type="button" class="quiet-button" hidden>Повторить</button>
    </div>`;
  history.innerHTML = `
    <div class="history-head"><h2>Мои записи</h2></div>
    <div class="history-empty"><p class="muted"></p></div>
    <div class="entry-list"></div>
    <button type="button" class="quiet-button" hidden>Показать ещё</button>`;

  const date = editor.querySelector('input[type=date]');
  const fields = [...editor.querySelectorAll('textarea')];
  const status = editor.querySelector('.save-state');
  const retry = editor.querySelector('button');
  const list = history.querySelector('.entry-list');
  const empty = history.querySelector('.history-empty');
  const more = history.querySelector('button');
  let selected = todayKey();
  let dirty = {};
  let shown = 7;
  let historyTimer;

  function showStatus(text, failed = false) {
    if (status.textContent !== text) status.textContent = text;
    status.classList.toggle('is-error', failed);
    retry.hidden = !failed;
  }

  function showHistory() {
    clearTimeout(historyTimer);
    let entries;
    try {
      entries = listEntries('days');
    } catch {
      list.replaceChildren();
      empty.hidden = false;
      empty.firstElementChild.textContent = 'Не удалось прочитать список записей.';
      more.hidden = true;
      return;
    }
    const items = entries.slice(0, shown).map(entry => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'entry-item';
      row.dataset.day = entry.id;
      if (entry.id === selected) row.setAttribute('aria-current', 'date');
      const time = document.createElement('time');
      time.dateTime = entry.id;
      time.textContent = historyDate.format(new Date(entry.id + 'T12:00:00'));
      const preview = document.createElement('span');
      preview.className = 'entry-preview';
      preview.textContent = (entry.first.trim() || entry.second.trim()).replace(/\s+/gu, ' ');
      row.append(time, preview);
      return row;
    });
    list.replaceChildren(...items);
    empty.hidden = !!entries.length;
    empty.firstElementChild.textContent = 'Здесь появятся дни, о которых ты написала.';
    more.hidden = entries.length <= shown;
  }

  function refreshFields(entry, keep) {
    for (const field of fields) {
      if (Object.hasOwn(keep, field.name)) continue;
      const value = entry?.[field.name] ?? '';
      if (field.value !== value) field.value = value;
    }
  }

  function loadDay() {
    date.max = todayKey();
    date.value = selected;
    try {
      const entry = readEntry('days', selected);
      refreshFields(entry, dirty);
      for (const field of fields) field.disabled = false;
      if (!Object.keys(dirty).length) {
        showStatus(entry ? 'Сохранено' : 'Фразы сохраняются автоматически');
      }
    } catch {
      for (const field of fields) field.disabled = true;
      showStatus('Не удалось открыть запись. Попробуй ещё раз.', true);
    }
    showHistory();
  }

  function warnIfUnsaved(event) {
    event.preventDefault();
    event.returnValue = '';
  }

  function save() {
    if (!Object.keys(dirty).length) return true;
    try {
      const entry = writeFields('days', selected, dirty);
      refreshFields(entry, dirty);
      dirty = {};
      window.removeEventListener('beforeunload', warnIfUnsaved);
      for (const field of fields) field.disabled = false;
      showStatus(entry ? 'Сохранено' : 'Запись пуста');
      clearTimeout(historyTimer);
      historyTimer = setTimeout(showHistory, 140);
      return true;
    } catch {
      window.addEventListener('beforeunload', warnIfUnsaved);
      showStatus('Не удалось сохранить. Текст пока остался в полях.', true);
      return false;
    }
  }

  function openDay(target) {
    if (!target || target > todayKey() || !save()) {
      date.value = selected;
      return;
    }
    if (selected !== target) {
      for (const field of fields) field.value = '';
      selected = target;
    }
    loadDay();
  }

  for (const field of fields) {
    field.addEventListener('input', () => {
      dirty[field.name] = field.value;
      save();
    });
  }
  retry.addEventListener('click', () => {
    if (save()) loadDay();
  });
  date.addEventListener('change', () => openDay(date.value));
  list.addEventListener('click', event => {
    const row = event.target.closest('[data-day]');
    if (!row) return;
    openDay(row.dataset.day);
    editor.querySelector('h2').focus({preventScroll: true});
    editor.scrollIntoView({block: 'start'});
  });
  more.addEventListener('click', () => {
    shown += 7;
    showHistory();
  });
  window.addEventListener('zametila-storage', event => {
    if (event.detail.kind && event.detail.kind !== 'days') return;
    if (!event.detail.id || event.detail.id === selected) loadDay();
    else showHistory();
  });
  let lastToday = selected;
  function resume() {
    if (document.hidden) return;
    const now = todayKey();
    if (now !== lastToday && selected === lastToday && !Object.keys(dirty).length && !fields.includes(document.activeElement)) {
      selected = now;
    }
    lastToday = now;
    loadDay();
  }
  window.addEventListener('pageshow', resume);
  document.addEventListener('visibilitychange', resume);
  loadDay();
}
