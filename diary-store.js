import {listEntries, newIdeaId, readEntry, todayKey} from './store.js';

const entries = 'zametila.v1/journal/';
const forms = 'zametila.v1/journal-forms/';
const sessionKey = 'zametila.diary-form';
const properties = ['date', 'first', 'second'];

function values(prefix) {
  const result = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) result.push(JSON.parse(localStorage.getItem(key)));
  }
  return result.filter(Boolean);
}

function legacy(day) {
  return day && {id: 'day-' + day.id, date: day.id, first: day.first, second: day.second};
}

function readJournal(id) {
  const entry = JSON.parse(localStorage.getItem(entries + id));
  return entry || (id?.startsWith('day-') ? legacy(readEntry('days', id.slice(4))) : null);
}

export function journalHistory() {
  const saved = new Map(listEntries('days').map(day => {
    const entry = legacy(day);
    return [entry.id, entry];
  }));
  for (const entry of values(entries)) saved.set(entry.id, entry);
  return [...saved.values()].sort((a, b) => b.date.localeCompare(a.date) ||
    Number(b.created ?? 0) - Number(a.created ?? 0) || b.id.localeCompare(a.id));
}

export function blankForm(date = todayKey(), base = null) {
  return {id: newIdeaId(), date, first: base?.first ?? '', second: base?.second ?? '', base};
}

function rememberForm(id) {
  try { sessionStorage.setItem(sessionKey, id); } catch { /* Local recovery still works. */ }
}

function alreadySaved(form) {
  return readJournal(form.base?.id ?? form.id)?.revision === form.id ||
    (form.base && readJournal(form.id)?.revision === form.id);
}

export function recoverForm() {
  let slot;
  try { slot = sessionStorage.getItem(sessionKey); } catch { /* Use the latest local draft. */ }
  if (slot === '-') return null;
  const draft = slot ? JSON.parse(localStorage.getItem(forms + slot)) :
    values(forms).filter(form => !alreadySaved(form)).sort((a, b) => b.updated - a.updated)[0];
  return draft && !alreadySaved(draft) ? draft : null;
}

function sameDraft(a, b) {
  return a && b && properties.every(key => a[key] === b[key]);
}

export function keepForm(form, previous) {
  const stored = JSON.parse(localStorage.getItem(forms + form.id));
  // A second tab can recover the same unfinished note. Fork when either copy diverges.
  if ((stored && !sameDraft(stored, previous)) || alreadySaved(form)) form.id = newIdeaId();
  if (form.first.trim() || form.second.trim() || form.base) {
    form.updated = Date.now();
    localStorage.setItem(forms + form.id, JSON.stringify(form));
    rememberForm(form.id);
  } else {
    localStorage.removeItem(forms + form.id);
    rememberForm('-');
  }
}

export function forgetForm(form) {
  rememberForm('-');
  const current = JSON.parse(localStorage.getItem(forms + form.id));
  if (sameDraft(current, form)) localStorage.removeItem(forms + form.id);
}

export async function saveForm(form) {
  // A single archive write commits both phrases. The revision identifies an interrupted retry.
  function commit() {
    const base = form.base;
    const target = readJournal(base?.id ?? form.id);
    const already = readJournal(form.id);
    if (sameDraft(already, form) && already.revision === form.id) return {copy: false};
    if (sameDraft(target, form) && target.revision === form.id) return {copy: false};
    const merged = {};
    let copy = false;
    for (const key of properties) {
      const changed = !base || base[key] !== form[key];
      merged[key] = changed ? form[key] : target?.[key] ?? form[key];
      if (target && changed && target[key] !== form[key] && (!base || target[key] !== base[key])) copy = true;
    }
    const id = copy ? (already ? newIdeaId() : form.id) : base?.id ?? form.id;
    const entry = {id, ...merged, revision: form.id, created: (copy ? null : target?.created) ?? Date.now()};
    localStorage.setItem(entries + id, JSON.stringify(entry));
    return {copy};
  }
  return navigator.locks ? navigator.locks.request('zametila-diary-save', commit) : commit();
}

export function affectsJournal(key) {
  return key === null || key.startsWith(entries) || key.startsWith('zametila.v1/days/');
}
