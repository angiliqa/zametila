import {readEntry, writeFields} from './store.js';

function validatePack(pack) {
  if (pack?.format !== 'zametila-drafts-v1' || !Array.isArray(pack.drafts) || !pack.drafts.length) {
    throw new Error('Выбери файл с идеями для «Заметила» в формате JSON.');
  }
  const ids = new Set();
  for (const [index, draft] of pack.drafts.entries()) {
    if (!draft || typeof draft.id !== 'string' || !/^import-[a-z0-9][a-z0-9-]{0,61}$/.test(draft.id) ||
        ids.has(draft.id) || !['visit', 'personal'].includes(draft.project) ||
        !['shoot', 'text', 'hook'].includes(draft.kind) || typeof draft.body !== 'string' || !draft.body.trim()) {
      throw new Error('Проверь карточку № ' + (index + 1) + ' в файле. Для каждой идеи нужны свой идентификатор, проект, тип и текст.');
    }
    ids.add(draft.id);
  }
  return pack.drafts;
}

export async function importDraftFile(file) {
  if (file.size > 2 * 1024 * 1024) throw new Error('Файл идей должен быть меньше 2 МБ.');
  let pack;
  try {
    pack = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Не удалось прочитать файл. Выбери JSON-файл с идеями для «Заметила».');
  }
  const drafts = validatePack(pack);

  function addMissing() {
    let added = 0;
    for (const {id, project, kind, body} of drafts) {
      // Imported IDs are stable across retries and sort below newly written drafts.
      const entryId = '0000000000-' + id;
      try {
        if (readEntry('drafts', entryId)) continue;
        // The text is the last field written. Incomplete rows remain invisible and can be retried.
        writeFields('drafts', entryId, {project, kind, body});
      } catch {
        throw new Error('Не удалось завершить добавление. За этот раз добавлено: ' + added +
          '. Проверь свободное место и выбери файл ещё раз.');
      }
      added++;
    }
    return {added, skipped: drafts.length - added};
  }
  if (navigator.locks) return navigator.locks.request('zametila.draft-import', addMissing);
  return addMissing();
}
