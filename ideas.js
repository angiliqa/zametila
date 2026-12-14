import {listEntries, newIdeaId, readEntry, writeFields} from './store.js';
import {nextWord, promptLabel} from './words.js';

const prompts = [
  ['best', 'Лучший', 'Что особенно порадовало?'],
  ['worst', 'Худший', 'Что пошло не так?'],
  ['first', 'Первый', 'Каким был первый раз?'],
  ['last', 'Последний', 'Что помнишь о последнем разе?']
];

function make(tag, className = '', text = '') {
  const part = document.createElement(tag);
  if (className) part.className = className;
  if (text) part.textContent = text;
  return part;
}

function action(text, className, handler) {
  const button = make('button', className, text);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

export function initIdeas() {
  const editor = document.querySelector('#ideas-editor');
  const history = document.querySelector('#ideas-history');
  const inputs = new Map();
  const rows = new Map();
  let activeId = newIdeaId();
  let pending = {};
  let suggestion = null;

  const editorHead = make('div', 'editor-head');
  const editorTitle = make('h2', '', 'Карточка слова');
  editorTitle.tabIndex = -1;
  const newButton = action('Новое слово', 'quiet-button', () => {
    if (!save()) return;
    openCard(newIdeaId(), null);
    suggestion = nextWord();
    inputs.get('noun').value = suggestion;
    updateLabels();
    showStatus('Запиши воспоминание, чтобы сохранить слово «' + suggestion + '».');
  });
  editorHead.append(editorTitle, newButton);

  const saveStatus = make('p', 'save-state');
  saveStatus.setAttribute('role', 'status');
  const retry = action('Повторить сохранение', 'quiet-button', save);
  retry.hidden = true;
  const footer = make('div', 'editor-status');
  footer.append(saveStatus, retry);

  function field(key, label, placeholder) {
    const wrap = make('label');
    const input = make(key === 'noun' ? 'input' : 'textarea');
    input.name = key;
    input.id = 'idea-' + key;
    input.placeholder = placeholder;
    if (key === 'noun') input.type = 'text';
    else input.rows = 3;
    input.addEventListener('input', () => {
      if (key === 'noun') {
        suggestion = null;
        updateLabels();
      } else if (suggestion !== null) {
        if (!input.value.trim() && !Object.keys(pending).length) return;
        pending.noun = suggestion;
      }
      pending[key] = input.value;
      save();
    });
    inputs.set(key, input);
    wrap.append(make('span', '', label), input);
    return wrap;
  }

  function updateLabels() {
    const word = inputs.get('noun').value;
    for (const [key, fallback] of prompts) {
      const label = inputs.get(key).labels[0].querySelector('span');
      label.textContent = promptLabel(word, key, fallback);
    }
  }

  const guide = make('details', 'word-guide');
  guide.append(
    make('summary', '', 'Как выбрать слово'),
    make('p', '', 'Возьми что-то знакомое из своей жизни. Например, «поездка». Какую поездку ты помнишь самой первой? Куда ездила в последний раз? Какую с удовольствием повторила бы? А какая прошла хуже всех?'),
    make('p', '', 'Начни с того, что пришло на ум. Хватит пары слов, которые помогут вспомнить эпизод. Остальные поля можно оставить пустыми.')
  );
  const noun = field('noun', 'Существительное', 'Нажми «Новое слово» или введи своё');
  const grid = make('div', 'idea-grid');
  for (const [key, label, placeholder] of prompts) grid.append(field(key, label, placeholder));
  editor.replaceChildren(editorHead, noun, guide, grid, footer);

  const historyHead = make('div', 'history-head');
  historyHead.append(make('h2', '', 'Мои слова'));
  const empty = make('p', 'muted', 'Здесь появятся слова, с которыми ты работала.');
  const historyError = make('p', 'muted', 'Не удалось открыть список слов.');
  historyError.setAttribute('role', 'alert');
  const reload = action('Открыть список ещё раз', 'quiet-button', () => refreshHistory());
  const list = make('ul', 'entry-list');
  history.replaceChildren(historyHead, historyError, reload, empty, list);

  function showStatus(text, failed = false) {
    if (saveStatus.textContent !== text) saveStatus.textContent = text;
    saveStatus.classList.toggle('is-error', failed);
    retry.hidden = !failed;
  }

  function showEmpty() {
    empty.hidden = rows.size > 0 || !historyError.hidden;
    list.hidden = rows.size === 0;
  }

  function updateRow(entry) {
    let row = rows.get(entry.id);
    if (!row) {
      const item = make('li');
      const button = action('', 'entry-item', () => {
        if (!save()) return;
        try {
          const latest = readEntry('ideas', entry.id);
          if (!latest) { refreshHistory(); return; }
          openCard(entry.id, latest);
          editorTitle.focus();
        } catch {
          historyError.hidden = reload.hidden = false;
          showEmpty();
        }
      });
      const heading = make('strong');
      const summary = make('small');
      button.append(heading, summary);
      item.append(button);
      item.dataset.ideaId = entry.id;
      const next = Array.from(list.children).find(child => child.dataset.ideaId < entry.id);
      list.insertBefore(item, next || null);
      row = {item, button, heading, summary};
      rows.set(entry.id, row);
    }
    const filled = prompts.map(([key]) => entry[key].trim()).filter(Boolean);
    const name = entry.noun.trim() || 'Без слова';
    const preview = filled.length ? filled[0].replace(/\s+/g, ' ').slice(0, 60) : '';
    const summary = filled.length + ' из 4' + (preview ? ' · ' + preview : '');
    if (row.heading.textContent !== name) row.heading.textContent = name;
    if (row.summary.textContent !== summary) row.summary.textContent = summary;
    if (entry.id === activeId) row.button.setAttribute('aria-current', 'true');
    else row.button.removeAttribute('aria-current');
  }

  function removeRow(id) {
    rows.get(id)?.item.remove();
    rows.delete(id);
  }

  function refreshHistory() {
    try {
      const entries = listEntries('ideas');
      const present = new Set(entries.map(entry => entry.id));
      for (const id of rows.keys()) if (!present.has(id)) removeRow(id);
      for (const entry of entries) updateRow(entry);
      historyError.hidden = reload.hidden = true;
      showEmpty();
      return entries;
    } catch {
      historyError.hidden = reload.hidden = false;
      showEmpty();
      return null;
    }
  }

  function openCard(id, entry) {
    rows.get(activeId)?.button.removeAttribute('aria-current');
    activeId = id;
    suggestion = null;
    rows.get(activeId)?.button.setAttribute('aria-current', 'true');
    for (const [key, input] of inputs) input.value = entry?.[key] || '';
    updateLabels();
    showStatus(entry ? 'Сохранено на этом устройстве' : '');
  }

  function warnIfUnsaved(event) {
    event.preventDefault();
    event.returnValue = '';
  }

  function save() {
    if (!Object.keys(pending).length) return true;
    let entry;
    try {
      entry = writeFields('ideas', activeId, pending);
    } catch {
      showStatus('Не удалось сохранить. Текст остался в карточке.', true);
      window.addEventListener('beforeunload', warnIfUnsaved);
      return false;
    }
    pending = {};
    suggestion = null;
    window.removeEventListener('beforeunload', warnIfUnsaved);
    if (entry) updateRow(entry);
    else removeRow(activeId);
    showEmpty();
    showStatus(entry ? 'Сохранено на этом устройстве' : 'Карточка пуста');
    return true;
  }

  const entries = refreshHistory();
  if (entries?.length) openCard(entries[0].id, entries[0]);
  window.addEventListener('zametila-storage', event => {
    const {kind, id} = event.detail;
    if (kind && kind !== 'ideas') return;
    const latest = refreshHistory();
    if (!latest || suggestion !== null || (id && id !== activeId)) return;
    const current = latest.find(entry => entry.id === activeId);
    for (const [key, input] of inputs) {
      const value = current?.[key] || '';
      if (!(key in pending) && input.value !== value) input.value = value;
    }
    updateLabels();
    if (!Object.keys(pending).length) showStatus(current ? 'Сохранено на этом устройстве' : '');
  });
}
