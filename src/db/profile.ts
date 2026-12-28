import type { WeightUnit } from '../lib/units.ts';
import type { Db } from './types.ts';

export function getWeightUnit(db: Db): WeightUnit {
  return db.getFirstSync<{ unit: WeightUnit }>('SELECT weight_unit AS unit FROM profile WHERE id = 1')!.unit;
}

export function setWeightUnit(db: Db, unit: WeightUnit) {
  db.runSync('UPDATE profile SET weight_unit = ? WHERE id = 1', unit);
}

/** Whether carbs are shown without fibre. */
export function getNetCarbs(db: Db): boolean {
  return db.getFirstSync<{ net: number }>('SELECT net_carbs AS net FROM profile WHERE id = 1')!.net === 1;
}

export function setNetCarbs(db: Db, net: boolean) {
  db.runSync('UPDATE profile SET net_carbs = ? WHERE id = 1', net ? 1 : 0);
}
