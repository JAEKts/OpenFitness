import { readSettings, type Settings } from '../lib/settings.ts';
import { now, type Db } from './types.ts';

export const getSettings = (db: Db): Settings =>
  readSettings(db.getAllSync<{ name: string; value: string }>('SELECT name, value FROM setting'));

export function changeSettings(db: Db, changes: Partial<Settings>) {
  for (const [name, value] of Object.entries(changes)) {
    db.runSync(
      `INSERT INTO setting (name, value) VALUES (?, ?)
       ON CONFLICT (name) DO UPDATE SET value = excluded.value, updated_at = ?`,
      name,
      JSON.stringify(value),
      now(),
    );
  }
}
