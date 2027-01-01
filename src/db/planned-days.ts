import type { PlannedDay } from '../lib/training-week.ts';
import type { Db } from './types.ts';

/** What someone planned for the days of the week. Empty for everyone who doesn't train by the week. */
export const getPlannedDays = (db: Db): PlannedDay[] =>
  db.getAllSync<PlannedDay>(
    `SELECT p.weekday, p.template_id AS templateId, p.folder_id AS folderId FROM planned_day p
     LEFT JOIN template t ON t.id = p.template_id LEFT JOIN folder f ON f.id = p.folder_id
     WHERE p.deleted_at IS NULL AND t.deleted_at IS NULL AND f.deleted_at IS NULL ORDER BY p.weekday`,
  );

/** Just the days, 0 for Sunday. */
export const plannedWeekdays = (db: Db): number[] => getPlannedDays(db).map(({ weekday }) => weekday);
