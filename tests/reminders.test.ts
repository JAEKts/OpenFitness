import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { removeWeighIn, saveWeighIn } from '../src/db/body.ts';
import { addMeal, removeMeal } from '../src/db/meals.ts';
import { remindersForPhone } from '../src/db/reminders.ts';
import { startWorkout } from '../src/db/workouts.ts';
import { newReminder, readReminders, withReminder } from '../src/lib/reminders.ts';
import { freshPhone } from './helpers.ts';

const phone = freshPhone();
after(phone.cleanUp);
const { db } = phone;
const day = '2026-03-02';

test('turning reminders on and off, and changing one', () => {
  let saved = withReminder(null, 'weight', newReminder('weight'));
  saved = withReminder(saved, 'meal:lunch', newReminder('meal:lunch'));
  assert.deepEqual(
    readReminders(saved).map(({ about, at }) => [about, at]),
    [['weight', 420], ['meal:lunch', 780]], // prettier-ignore
  );
  saved = withReminder(saved, 'weight', { about: 'weight', at: 400, weekdays: [1] });
  assert.deepEqual(readReminders(saved).find(({ about }) => about === 'weight')?.weekdays, [1]);
  saved = withReminder(withReminder(saved, 'weight', null), 'meal:lunch', null);
  assert.equal(saved, null);
});

test('there’s nothing to remind you of once it’s logged', () => {
  const doneOn = (about: 'weight' | 'workout' | 'meal:lunch') =>
    remindersForPhone(db, [newReminder(about)], day, 1)[0]!.doneOn;
  assert.deepEqual([doneOn('weight'), doneOn('workout'), doneOn('meal:lunch')], [null, null, null]);

  saveWeighIn(db, day, 90, 'kg');
  startWorkout(db, day, 'Push');
  assert.deepEqual([doneOn('weight'), doneOn('workout'), doneOn('meal:lunch')], [day, day, null]);
  removeWeighIn(db, day);
  assert.equal(doneOn('weight'), null, 'and it’s back when you take that away');
});

test('the phone gets a list it can use by itself', () => {
  const [one] = remindersForPhone(db, [{ about: 'workout', at: 1020, weekdays: [1, 3, 5] }], day, 1);
  assert.deepEqual([one!.at, one!.weekdays, one!.page], [1020, 0b101010, 'workouts']);
  const [lunch] = remindersForPhone(db, [newReminder('meal:lunch')], day, 1);
  assert.deepEqual([lunch!.title, lunch!.page], ['What did you have for lunch?', 'add-food?meal=lunch']);
});

test('a meal of your own keeps its name, and one that’s gone has no reminder', () => {
  const id = addMeal(db, 'Second Breakfast');
  const own = [newReminder(`meal:${id}`)];
  assert.equal(remindersForPhone(db, own, day, 1)[0]!.title, 'What did you have for Second Breakfast?');
  removeMeal(db, id);
  assert.deepEqual(remindersForPhone(db, own, day, 1), []);
});
