import type { WeightUnit } from '../lib/units.ts';
import type { Db } from './types.ts';

export function getWeightUnit(db: Db): WeightUnit {
  return db.getFirstSync<{ unit: WeightUnit }>('SELECT weight_unit AS unit FROM profile WHERE id = 1')!.unit;
}

export function setWeightUnit(db: Db, unit: WeightUnit) {
  db.runSync('UPDATE profile SET weight_unit = ? WHERE id = 1', unit);
}
