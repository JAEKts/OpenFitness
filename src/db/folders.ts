import { newId, now, type Db } from './types.ts';

/** Templates that belong together, such as the days of a program. */
export type Folder = { id: string; name: string; isOpen: boolean };

export const getFolders = (db: Db): Folder[] =>
  db
    .getAllSync<Omit<Folder, 'isOpen'> & { isOpen: number }>(
      'SELECT id, name, is_open AS isOpen FROM folder WHERE deleted_at IS NULL ORDER BY position, created_at, rowid',
    )
    .map((folder) => ({ ...folder, isOpen: folder.isOpen === 1 }));

export function addFolder(db: Db, name: string): string {
  const id = newId(db);
  db.runSync(
    'INSERT INTO folder (id, name, position) VALUES (?, ?, (SELECT coalesce(max(position), 0) + 1 FROM folder))',
    id,
    name,
  );
  return id;
}

/** Shows or hides its templates. */
export function openFolder(db: Db, id: string, isOpen: boolean) {
  db.runSync('UPDATE folder SET is_open = ? WHERE id = ?', isOpen ? 1 : 0, id);
}

export function renameFolder(db: Db, id: string, name: string) {
  db.runSync('UPDATE folder SET name = ? WHERE id = ?', name, id);
}

/** Its templates stay, outside of any folder. With `everything`, they go too. */
export function removeFolder(db: Db, id: string, everything = false) {
  if (everything)
    db.runSync('UPDATE template SET deleted_at = ? WHERE folder_id = ? AND deleted_at IS NULL', now(), id);
  else {
    db.runSync('UPDATE template SET folder_id = NULL WHERE folder_id = ?', id);
    db.runSync('UPDATE planned_day SET folder_id = NULL WHERE folder_id = ?', id); // they still take turns
  }
  db.runSync('UPDATE folder SET deleted_at = ? WHERE id = ?', now(), id);
}

/** Null takes it out of its folder. */
export function putInFolder(db: Db, templateId: string, folderId: string | null) {
  db.runSync('UPDATE template SET folder_id = ? WHERE id = ?', folderId, templateId);
}

export function moveFolder(db: Db, id: string, direction: 'up' | 'down') {
  const ids = getFolders(db).map((folder) => folder.id);
  const at = ids.indexOf(id);
  const to = at + (direction === 'up' ? -1 : 1);
  if (at < 0 || to < 0 || to >= ids.length) return;
  [ids[at], ids[to]] = [ids[to]!, ids[at]!];
  ids.forEach((each, position) => db.runSync('UPDATE folder SET position = ? WHERE id = ?', position + 1, each));
}
