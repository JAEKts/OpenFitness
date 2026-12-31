import type * as fhir from 'fhir/r4';

import { type DoneExercise, type DoneSet, type DoneWorkout, dayTotals, type Logged } from '../db/export.ts';
import { macroCodes } from '../db/foods.ts';
import type { Day } from './dates.ts';
import { isBuiltIn, type MeasureKind } from './measures.ts';
import { amountText } from './portions.ts';
import { groupBy } from './scale.ts';
import type { WeightUnit } from './units.ts';

/**
 * Writes what was logged as FHIR, the standard that health records are exchanged in. It's Release 4, the one
 * that US rules name. docs/fhir.md says how each part of the app fits in it, and lists the app's own codes, for
 * what no public list has.
 */
const ownCodes = 'https://github.com/JAEKts/OpenFitness/blob/main/docs/fhir.md';
/** Only a name for where things are. Every reference has to start with it. */
const base = 'https://github.com/JAEKts/OpenFitness/fhir';
const loincCodes = 'http://loinc.org';
const unitCodes = 'http://unitsofmeasure.org';
/** ISO/IEEE 11073, from its part on strength machines. */
const deviceCodes = 'urn:iso:std:iso:11073:10101';
const categories = 'http://terminology.hl7.org/CodeSystem/observation-category';
const activityCodes = 'http://hl7.org/fhir/us/physical-activity/CodeSystem/pa-temporary-codes';

const vitalSign: fhir.CodeableConcept[] = [{ coding: [{ system: categories, code: 'vital-signs' }] }];
const activity: fhir.CodeableConcept[] = [
  { coding: [{ system: categories, code: 'activity' }] },
  { coding: [{ system: activityCodes, code: 'PhysicalActivity' }] },
];

type Quantity = fhir.Quantity & { value: number };

const loinc = (code: string, display: string): fhir.CodeableConcept => ({
  coding: [{ system: loincCodes, code, display }],
});
const own = (code: string, text: string): fhir.CodeableConcept => ({ coding: [{ system: ownCodes, code }], text });
const device = (code: string, display: string, text: string, also: fhir.Coding[] = []): fhir.CodeableConcept => ({
  coding: [{ system: deviceCodes, code, display }, ...also],
  text,
});
/** LOINC has a code for these two that says how they were measured. The others have codes of our own. */
const measureCodes: Partial<Record<MeasureKind, fhir.CodeableConcept>> = {
  body_fat: loinc('41982-0', 'Percentage of body fat Measured'),
  waist: loinc('8280-0', 'Waist Circumference at umbilicus by Tape measure'),
};
/** Any program knows the first one, and the second one adds that it was at rest. */
const withResting: fhir.CodeableConcept = {
  coding: [
    { system: loincCodes, code: '8867-4', display: 'Heart rate' },
    { system: loincCodes, code: '40443-4', display: 'Heart rate --resting' },
  ],
};
const quantity = (value: number, unit: string, code = unit): Quantity => ({
  value: Number(value.toPrecision(7)),
  unit,
  system: unitCodes,
  code,
});
const weigh = (value: number, unit: WeightUnit) => quantity(value, unit, unit === 'lb' ? '[lb_av]' : 'kg');
/** An amount in a day. With `partial`, it's at least that much. */
const perDay = (value: number, unit: string, partial = false): Quantity => ({
  ...quantity(value, `${unit === 'ug' ? 'mcg' : unit}/day`, `${unit}/(24.h)`),
  ...(partial && { comparator: '>=' }),
});

/** LOINC's codes for what someone ate in a day, by USDA's numbers. It has 32 of them, out of 65. */
const intake: Record<number, [code: string, name: string]> = {
  208: ['75298-0', 'Calorie'],
  203: ['75299-8', 'Protein'],
  205: ['75296-4', 'Carbohydrate'],
  204: ['75297-2', 'Fat'],
  291: ['81133-1', 'Fiber'],
  606: ['81033-3', 'Saturated fat'],
  605: ['81034-1', 'Trans fat'],
  645: ['81897-1', 'Monounsaturated fat'],
  646: ['81131-5', 'Polyunsaturated fat'],
  601: ['81021-8', 'Cholesterol'],
  629: ['81029-1', 'Eicosapentaenoate'],
  621: ['81037-4', 'Docosahexaenoate (DHA)'],
  320: ['81072-1', 'Vitamin A'],
  323: ['81076-2', 'Vitamin E'],
  328: ['81929-2', 'Vitamin D'],
  430: ['81078-8', 'Vitamin K'],
  401: ['81074-7', 'Vitamin C'],
  404: ['81927-6', 'Vitamin B1 (Thiamine)'],
  405: ['81070-5', 'Vitamin B2 (Riboflavin)'],
  406: ['81135-6', 'Vitamin B3 (Niacin)'],
  410: ['81068-9', 'Vitamin B5 (Pantothenate)'],
  415: ['81064-8', 'Vitamin B6'],
  417: ['81066-3', 'Vitamin B9 (Folate)'],
  418: ['81062-2', 'Vitamin B12'],
  301: ['81137-2', 'Calcium'],
  303: ['81082-0', 'Iron'],
  304: ['81005-1', 'Magnesium'],
  315: ['81007-7', 'Manganese'],
  305: ['81132-3', 'Phosphorus'],
  306: ['81010-1', 'Potassium'],
  307: ['81011-9', 'Sodium'],
  309: ['81089-5', 'Zinc'],
  312: ['81027-5', 'Copper'],
  317: ['81087-9', 'Selenium'],
  262: ['80489-8', 'Caffeine'],
};
function eaten(code: number, name: string): fhir.CodeableConcept {
  const [known, called] = intake[code] ?? [];
  return known ? loinc(known, `${called} intake 24 hour Estimated`) : own(`nutrient-${code}`, name);
}

/** FHIR's ids are short, with only letters, digits, dashes and dots. A few digits keep changed ones apart. */
function toId(id: string): string {
  const clean = id.replace(/[^A-Za-z0-9.-]/g, '-');
  if (clean === id && id.length <= 64) return id;
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  return `${clean.slice(0, 50)}-${(hash >>> 0).toString(16)}`;
}

const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** What an observation is about. Every one here is the person's own, and final. */
const observation = (
  subject: fhir.Reference,
  id: string,
  code: fhir.CodeableConcept,
  rest: Omit<fhir.Observation, 'resourceType' | 'status' | 'subject' | 'code' | 'id'>,
): fhir.Observation => ({ resourceType: 'Observation', id, status: 'final', code, subject, ...rest });

/**
 * Everything in the period, the person first. `person` is an id that stays the same for this phone, and `on` is
 * today, for what the app only knows as it is now.
 */
export function toFhir(data: Logged, person: string, name: string, on: Day): fhir.FhirResource[] {
  const { about, unit, food, nutrients, goals, targets, trainingDays } = data;
  const subject = { reference: `Patient/${toId(person)}` };
  /** For what has no id of its own, so that two people's never clash. */
  const idFor = (what: string) => `${what}-${toId(person).slice(0, 13)}`;
  const observe = observation.bind(null, subject);
  const patient: fhir.Patient = {
    resourceType: 'Patient',
    id: toId(person),
    ...(name && { name: [{ text: name }] }),
    ...(about.sex && { gender: about.sex }),
  };
  const resources: fhir.FhirResource[] = [patient];

  // The app asks for an age, not for a birthday.
  if (about.age !== null) {
    const age = quantity(about.age, 'years', 'a');
    resources.push(observe(idFor('age'), loinc('30525-0', 'Age'), { effectiveDateTime: on, valueQuantity: age }));
  }
  if (about.heightCm !== null) {
    resources.push(
      observe(idFor('height'), loinc('8302-2', 'Body height'), {
        category: vitalSign,
        effectiveDateTime: on,
        valueQuantity: quantity(about.heightCm, 'cm'),
      }),
    );
  }
  for (const { id, at, value, unit } of data.weighIns) {
    resources.push(
      observe(toId(id), loinc('29463-7', 'Body weight'), {
        meta: { profile: ['http://hl7.org/fhir/StructureDefinition/bodyweight'] },
        category: vitalSign,
        effectiveDateTime: at,
        valueQuantity: weigh(value, unit),
      }),
    );
  }

  for (const { id, at, kind, name, value, second, unit } of data.measurements) {
    const rest = { category: vitalSign, effectiveDateTime: at };
    const profile = (name: string) => ({ meta: { profile: [`http://hl7.org/fhir/StructureDefinition/${name}`] } });
    const pressure = (mmHg: number) => quantity(mmHg, 'mmHg', 'mm[Hg]');
    resources.push(
      kind === 'blood_pressure'
        ? observe(toId(id), loinc('85354-9', 'Blood pressure panel with all children optional'), {
            ...profile('bp'),
            ...rest,
            component: [
              { code: loinc('8480-6', 'Systolic blood pressure'), valueQuantity: pressure(value) },
              { code: loinc('8462-4', 'Diastolic blood pressure'), valueQuantity: pressure(second ?? 0) },
            ],
          })
        : kind === 'heart_rate'
          ? observe(toId(id), withResting, {
              ...profile('heartrate'),
              ...rest,
              valueQuantity: quantity(value, 'beats/min', '/min'),
            })
          : !isBuiltIn(kind)
            ? // It can be anything, in any unit, so there's no code for it and it isn't called a vital sign.
              observe(
                toId(id),
                { text: name },
                { effectiveDateTime: at, valueQuantity: { value, ...(unit && { unit }) } },
              )
            : observe(toId(id), measureCodes[kind] ?? own(kind.replace('_', '-'), `${name} circumference`), {
                ...rest,
                valueQuantity: quantity(value, unit, unit === 'in' ? '[in_i]' : unit),
              }),
    );
  }

  // Release 4 has nothing for one food, so each day is one observation, and its text says what was eaten.
  for (const [day, items] of groupBy(food, ({ day }) => day)) {
    const lines = items.map(({ meal, name, brand, portion, quantity, amount, unit }) =>
      escaped([`${meal}: ${name}`, brand, amountText(portion, quantity, amount, unit)].filter(Boolean).join(', ')),
    );
    const totals = dayTotals(items, nutrients);
    resources.push(
      observe(idFor(`food-${day}`), loinc('75284-0', 'Food and nutrient intake panel'), {
        text: {
          status: 'additional',
          div: `<div xmlns="http://www.w3.org/1999/xhtml"><ul><li>${lines.join('</li><li>')}</li></ul></div>`,
        },
        category: [{ text: 'Nutrition' }],
        effectivePeriod: { start: day, end: day },
        component: nutrients.flatMap(({ code, name, unit }) => {
          const total = totals.get(code);
          return total ? { code: eaten(code, name), valueQuantity: perDay(total.amount, unit, total.partial) } : [];
        }),
      }),
    );
  }

  for (const { id, kind, rate, from, until, targetKg } of goals) {
    const text = { gain: 'Gain weight', maintain: 'Stay at the same weight', lose: 'Lose weight' }[kind];
    resources.push({
      resourceType: 'Goal',
      id: toId(id),
      lifecycleStatus: until ? 'completed' : 'active',
      description: { text },
      subject,
      startDate: from,
      ...(until && { statusDate: until }),
      target: [
        { measure: loinc('90734-5', 'Body weight change goal'), detailCodeableConcept: { text } },
        { measure: own('weight-change', 'Change of body weight'), detailQuantity: quantity(rate, '% a week', '%/wk') },
        ...(targetKg === null
          ? []
          : [{ measure: loinc('29463-7', 'Body weight'), detailQuantity: weigh(targetKg, 'kg') }]),
      ],
    } satisfies fhir.Goal);
  }
  targets.forEach(({ from, ...target }, i) => {
    if (target.kcal <= 0) return; // no targets from then on
    const until = targets[i + 1]?.from;
    resources.push({
      resourceType: 'Goal',
      id: idFor(`targets-${from}`),
      lifecycleStatus: until ? 'completed' : 'active',
      description: { text: 'What to eat in a day' },
      subject,
      startDate: from,
      ...(until && { statusDate: until }),
      target: Object.entries(macroCodes).flatMap(([macro, code]) =>
        macro in target
          ? {
              measure: eaten(code, macro),
              detailQuantity: perDay(target[macro as keyof typeof target], macro === 'kcal' ? 'kcal' : 'g'),
            }
          : [],
      ),
    } satisfies fhir.Goal);
  });
  if (trainingDays) {
    const names = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
    resources.push({
      resourceType: 'CarePlan',
      id: idFor('training-days'),
      status: 'active',
      intent: 'plan',
      title: 'Training days',
      subject,
      activity: [
        {
          detail: {
            kind: 'ServiceRequest',
            status: 'scheduled',
            code: { text: 'Strength training' },
            scheduledTiming: { repeat: { dayOfWeek: trainingDays.map((day) => names[day]!) } },
          },
        },
      ],
    } satisfies fhir.CarePlan);
  }

  const burn = data.burned.at(-1);
  if (burn && food.length > 0) {
    const kcal = (value: number) => perDay(Math.round(value), 'kcal');
    resources.push(
      observe(idFor(`burn-${burn.day}`), loinc('41979-6', 'Calories burned in 24 hour Calculated'), {
        category: activity.slice(0, 1),
        effectivePeriod: { start: data.from, end: burn.day },
        valueQuantity: kcal(burn.burn),
        component: [
          { code: own('burn-low', 'Low end of the likely range'), valueQuantity: kcal(burn.low) },
          { code: own('burn-high', 'High end of the likely range'), valueQuantity: kcal(burn.high) },
        ],
      }),
    );
  }
  for (const { day, note } of data.notes) {
    const code = loinc('48767-8', 'Annotation comment [Interpretation] Narrative');
    resources.push(observe(idFor(`note-${day}`), code, { effectiveDateTime: day, valueString: note }));
  }
  return [...resources, ...data.workouts.flatMap((workout) => workoutToFhir(workout, subject, unit))];
}

/** A workout is a group that points to its sets, the way the US guide for physical activity does it. */
function workoutToFhir(workout: DoneWorkout, subject: fhir.Reference, unit: WeightUnit): fhir.Observation[] {
  const { name, startedAt, finishedAt, exercises } = workout;
  const id = toId(workout.id);
  const about = { category: activity, performer: [subject] };
  const during = { ...about, effectivePeriod: { start: startedAt, end: finishedAt } };
  const minutes = (Date.parse(finishedAt) - Date.parse(startedAt)) / 60_000;
  const noted = (text: string | null) =>
    text === null ? {} : { note: [{ authorReference: subject, time: finishedAt, text }] };

  const parts: fhir.Observation[] = [];
  if (exercises.some(({ tracking }) => tracking !== 'distance_duration')) {
    parts.push(
      observation(subject, `kind-${id.slice(0, 59)}`, loinc('73985-4', 'Exercise activity'), {
        ...during,
        valueCodeableConcept: loinc('LA33433-6', 'Weight-lifting'),
      }),
    );
  }
  if (minutes > 0) {
    parts.push(
      observation(subject, `time-${id.slice(0, 59)}`, loinc('55411-3', 'Exercise duration'), {
        ...during,
        valueQuantity: quantity(minutes, 'min'),
      }),
    );
  }
  for (const exercise of exercises) {
    exercise.sets.forEach((set, i) =>
      parts.push(
        observation(subject, toId(set.id), device('8454344', 'MDC_HF_SET', 'Set'), {
          ...about,
          effectiveDateTime: set.at,
          valueCodeableConcept: own(`exercise-${exercise.exerciseId}`, exercise.name),
          ...(exercise.muscles && { bodySite: { text: exercise.muscles } }),
          component: setToFhir(exercise, set, i + 1, unit),
          ...(i === 0 && noted(exercise.notes)),
        }),
      ),
    );
  }
  const group = observation(
    subject,
    id,
    { coding: [{ system: activityCodes, code: 'PAPanel' }], text: name },
    { ...during, hasMember: parts.map((part) => ({ reference: `Observation/${part.id}` })), ...noted(workout.notes) },
  );
  return [group, ...parts];
}

const setKinds = { normal: null, warmup: 'Warm-up', drop: 'Drop set', failure: 'To failure' };

function setToFhir(
  exercise: DoneExercise,
  set: DoneSet,
  number: number,
  unit: WeightUnit,
): fhir.ObservationComponent[] {
  const repetitions = { system: loincCodes, code: '100298-9', display: 'Repetition count' };
  const parts: fhir.ObservationComponent[] = [{ code: own('set-number', 'Which set'), valueInteger: number }];
  const add = (code: fhir.CodeableConcept, value: Omit<fhir.ObservationComponent, 'code'>) =>
    parts.push({ code, ...value });

  if (set.reps !== null) {
    add(device('8454548', 'MDC_HF_REPETITION_COUNT', 'Repetitions', [repetitions]), { valueInteger: set.reps });
  }
  if (set.weight !== null) {
    const weight = weigh(set.weight, set.weightUnit ?? unit);
    add(device('8454552', 'MDC_HF_RESISTANCE', 'Weight'), { valueQuantity: weight });
  }
  if (set.duration_s !== null) {
    add(loinc('55411-3', 'Exercise duration'), { valueQuantity: quantity(set.duration_s, 's') });
  }
  if (set.distance_m !== null) {
    add(device('8454247', 'MDC_HF_DISTANCE', 'Distance'), { valueQuantity: quantity(set.distance_m, 'm') });
  }
  if (set.rpe !== null) {
    const effort = quantity(set.rpe, 'out of 10', '{score}');
    add(loinc('82289-0', 'Rating of perceived exertion [Score]'), { valueQuantity: effort });
  }
  const kind = setKinds[set.type];
  if (kind) add(own('set-kind', 'Kind of set'), { valueCodeableConcept: own(`set-kind-${set.type}`, kind) });
  if (exercise.group !== null) add(own('superset', 'Superset'), { valueInteger: exercise.group });
  if (exercise.rest !== null) {
    add(own('rest', 'Rest after the set'), { valueQuantity: quantity(exercise.rest, 's') });
  }
  return parts;
}

/** One JSON document, which most software for health records reads. */
export const toBundle = (resources: fhir.FhirResource[]): string =>
  JSON.stringify({
    resourceType: 'Bundle',
    type: 'collection',
    entry: resources.map((resource) => ({ fullUrl: `${base}/${resource.resourceType}/${resource.id}`, resource })),
  } satisfies fhir.Bundle);

/** A .phr file, from HL7's draft for personal health records: one record a line, with a cover near the top. */
export function toPhr([person, ...others]: fhir.FhirResource[], at: Date): string {
  const reference = { reference: `Patient/${person!.id}` };
  const cover: fhir.Composition = {
    resourceType: 'Composition',
    id: `cover-${person!.id!.slice(0, 50)}`,
    status: 'final',
    type: loinc('11503-0', 'Medical records'),
    subject: reference,
    date: at.toISOString(),
    author: [reference],
    title: 'OpenFitness export',
  };
  return [person, cover, ...others].map((resource) => `${JSON.stringify(resource)}\n`).join('');
}
