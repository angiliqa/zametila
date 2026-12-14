const namespace = 'zametila.v1/';
const fields = {
  days: ['first', 'second'],
  ideas: ['noun', 'best', 'worst', 'first', 'last'],
  drafts: ['kind', 'body']
};
const readFailure = 'Не удалось открыть записи на этом устройстве. Проверь доступ к хранилищу браузера.';
const writeFailure = 'Не удалось сохранить текст на устройстве. Проверь свободное место и попробуй ещё раз.';

export function todayKey() {
  const d = new Date();
  return [String(d.getFullYear()).padStart(4, '0'), String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0')].join('-');
}

export function newIdeaId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const random = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  return Date.now().toString(36).padStart(10, '0') + '-' + random;
}

function validId(kind, id) {
  if (typeof id !== 'string') return false;
  if (kind === 'days') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(id)) return false;
    const date = new Date(id + 'T12:00:00Z');
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === id;
  }
  return (kind === 'ideas' || kind === 'drafts') && /^[a-z0-9-]{1,80}$/.test(id);
}

export function readEntry(kind, id) {
  if (!validId(kind, id)) throw new Error('Не удалось определить запись.');
  const result = {id};
  try {
    for (const field of fields[kind]) {
      result[field] = localStorage.getItem(namespace + kind + '/' + id + '/' + field) ?? '';
    }
  } catch {
    throw new Error(readFailure);
  }
  if (kind === 'drafts') return result.body.trim() ? result : null;
  return fields[kind].some(field => result[field].trim()) ? result : null;
}

export function listEntries(kind) {
  if (!Object.hasOwn(fields, kind)) throw new Error('Неизвестный раздел.');
  const prefix = namespace + kind + '/';
  const ids = new Set();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const [id, field] = key.slice(prefix.length).split('/');
      if (validId(kind, id) && fields[kind].includes(field)) ids.add(id);
    }
    return [...ids].sort().reverse().map(id => readEntry(kind, id)).filter(Boolean);
  } catch {
    throw new Error(readFailure);
  }
}

export function writeFields(kind, id, patch) {
  if (!validId(kind, id)) throw new Error('Не удалось определить запись.');
  const entries = Object.entries(patch);
  if (!entries.every(([name, value]) => fields[kind].includes(name) && typeof value === 'string')) {
    throw new Error('Не удалось прочитать изменения.');
  }
  if (kind === 'drafts' && Object.hasOwn(patch, 'kind') && !['shoot', 'text', 'hook'].includes(patch.kind)) {
    throw new Error('Выбери тип черновика.');
  }
  // An individual field has its own key, so independent edits from two tabs do not overwrite each other.
  try {
    if (kind === 'drafts' && Object.hasOwn(patch, 'body') && !patch.body.trim()) {
      for (const field of fields.drafts) localStorage.removeItem(namespace + kind + '/' + id + '/' + field);
      return null;
    }
    if (kind === 'drafts' && !Object.hasOwn(patch, 'body') && !readEntry(kind, id)) return null;
    for (const [field, value] of entries) {
      const key = namespace + kind + '/' + id + '/' + field;
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    }
  } catch {
    // A caller retains pending text until the complete patch succeeds; retries are idempotent.
    throw new Error(writeFailure);
  }
  return readEntry(kind, id);
}

window.addEventListener('storage', event => {
  if (event.key !== null && !event.key.startsWith(namespace)) return;
  const [kind, id] = event.key?.slice(namespace.length).split('/') ?? [];
  if (event.key !== null && !validId(kind, id)) return;
  window.dispatchEvent(new CustomEvent('zametila-storage', {detail: {kind: kind ?? null, id: id ?? null}}));
});
