import type { Measurement } from '../db/measurements.ts';
import type { Summary } from '../db/summary.ts';
import { checkDays } from './burn.ts';
import { addDays, addMonths, type Day, dayNumber, englishDate, toMonth } from './dates.ts';
import { macroKcal, macros, toPercent } from './macros.ts';
import { allMeasures, inUnit, lengthUnit, showMeasure } from './measures.ts';
import { drawBox, drawDots, drawLine, drawText, fitText, type Letters, type Pdf, textWidth, wrapText } from './pdf.ts';
import { average, groupBy, ticks } from './scale.ts';
import { showSet } from './set-summary.ts';
import { capital } from './text.ts';
import { weeklyChange } from './trend.ts';
import { convertWeight, showHeight } from './units.ts';

/**
 * Lays out the summary for a doctor, a dietitian or a coach. They don't know the app and have a minute, so
 * what matters most comes first, and it says how far each number can be trusted.
 */
const quiet = '#5A6167';
const hair = '#D3D7D9';
const steel = '#9BA4AA';
const small: Letters = { size: 8.5, colour: quiet };
const margin = 50;

/** The words are English, so the numbers are too, whatever the phone is set to. */
const show = (value: number, decimals = 0) => value.toLocaleString('en-US', { maximumFractionDigits: decimals });
const tens = (value: number) => show(Math.round(value / 10) * 10);
const count = (n: number, word: string) => `${show(n)} ${word}${n === 1 ? '' : 's'}`;

/** The FDA's Daily Values by USDA's numbers, for a diet of 2,000 calories. Sugar has none. */
const dailyValues: Record<number, number> = {
  291: 28,
  606: 20,
  601: 300,
  307: 2300,
  306: 4700,
  301: 1300,
  303: 18,
  328: 20,
};

type Column = { title: string; width: number; align?: 'left' | 'right' };
type Plot = { from: Day; to: Day; height: number; low: number; high: number; isUs: boolean };

/** Pages that fill up from top to bottom. */
function paper(width: number, height: number) {
  const pages: string[][] = [[]];
  const right = width - margin;
  const across = (y: number, thick = 0.5, to = right) =>
    drawLine([{ x: margin, y }, { x: to, y }], { colour: hair, width: thick }); // prettier-ignore
  const sheet = {
    y: margin,
    width: right - margin,
    draw: (...marks: string[]) => void pages.at(-1)!.push(...marks),
    /** Goes on to the next page when there's less room than this. The last bit is for the page number. */
    keep(room: number) {
      if (sheet.y + room <= height - margin - 24) return;
      pages.push([]);
      sheet.y = margin;
    },
    rule() {
      sheet.draw(across(sheet.y, 0.75));
    },
    /** `room` is for what has to stay on the same page as the heading. */
    heading(title: string, room: number) {
      sheet.keep(room + 44);
      if (sheet.y > margin) {
        sheet.y += 14;
        sheet.rule();
      }
      sheet.y += 21;
      sheet.draw(drawText(title, margin, sheet.y, { size: 13, bold: true }));
      sheet.y += 4;
    },
    paragraph(text: string, letters: Letters = {}) {
      const step = (letters.size ?? 10) * 1.4;
      for (const line of wrapText(text, sheet.width, letters)) {
        sheet.keep(step);
        sheet.y += step;
        sheet.draw(drawText(line, margin, sheet.y, letters));
      }
      sheet.y += 4;
    },
    /** Columns share out the page: a width of 2 is twice as wide as one of 1. */
    table(columns: Column[], rows: string[][]) {
      const all = columns.reduce((sum, column) => sum + column.width, 0);
      let x = margin;
      const places = columns.map(({ width, align = 'right' }) => {
        const from = x;
        x += (width / all) * sheet.width;
        return { x: align === 'left' ? from : x, align, room: x - from - 8 };
      });
      const line = (cells: string[], letters: Letters) =>
        places.forEach(({ x, align, room }, i) =>
          sheet.draw(drawText(fitText(cells[i]!, room, letters), x, sheet.y, { ...letters, align })),
        );
      sheet.keep(50);
      sheet.y += 16;
      line(columns.map(({ title }) => title), small); // prettier-ignore
      sheet.y += 5;
      for (const cells of rows) {
        sheet.keep(16);
        sheet.draw(across(sheet.y));
        sheet.y += 11.5;
        line(cells, {});
        sheet.y += 4.5;
      }
    },
    /** `draw` gets where a date and a value go. A date is the number of a day, and its middle is a half further. */
    chart({ from, to, height, low, high, isUs }: Plot, draw: (x: Scale, y: Scale) => string[]) {
      sheet.keep(height + 34);
      const end = right - 38; // the numbers are on the right
      const marks = ticks(low, high);
      const top = sheet.y + 10;
      const first = dayNumber(from);
      const x: Scale = (at) => margin + ((at - first) / (dayNumber(to) + 1 - first)) * (end - margin);
      const y: Scale = (value) => top + height * (1 - (value - marks[0]!) / (marks.at(-1)! - marks[0]!));
      for (const mark of marks) {
        sheet.draw(
          across(y(mark), 0.5, end),
          drawText(show(mark, 1), right, y(mark) + 3, { ...small, align: 'right' }),
        );
      }
      sheet.draw(...draw(x, y));
      for (const { day, label } of datesBetween(from, to, isUs)) {
        const at = x(dayNumber(day));
        if (at + textWidth(label, small) <= end) sheet.draw(drawText(label, at, top + height + 13, small));
      }
      sheet.y = top + height + 17;
    },
    /** The pages with their numbers, and at the bottom of each what it's from. */
    finish: (from: string) =>
      pages.map((marks, i) =>
        [
          ...marks,
          drawText(fitText(from, sheet.width - 70, small), margin, height - margin, small),
          drawText(`Page ${i + 1} of ${pages.length}`, right, height - margin, { ...small, align: 'right' }),
        ].join('\n'),
      ),
  };
  return sheet;
}
type Scale = (value: number) => number;

/** The dates to put under a chart: a few days, the first of each month, or the years. */
function datesBetween(from: Day, to: Day, isUs: boolean): { day: Day; label: string }[] {
  const days = dayNumber(to) - dayNumber(from) + 1;
  if (days <= 45) {
    const every = Math.ceil(days / 7);
    const marks = Array.from({ length: Math.ceil(days / every) }, (_, i) => addDays(from, i * every));
    return marks.map((day) => ({ day, label: englishDate(day, 'day', isUs) }));
  }
  const months: Day[] = [];
  let month = from.endsWith('-01') ? toMonth(from) : addMonths(toMonth(from), 1);
  for (; `${month}-01` <= to; month = addMonths(month, 1)) months.push(`${month}-01`);
  if (months.length > 30) {
    return months.filter((day) => day.endsWith('-01-01')).map((day) => ({ day, label: day.slice(0, 4) }));
  }
  const every = Math.ceil(months.length / 8);
  return months.filter((_, i) => i % every === 0).map((day) => ({ day, label: englishDate(day, 'month', isUs) }));
}

export function makeSummary(data: Summary, name: string): Pdf {
  const { from, to, about, units, goal, trend, weighIns, eaten, targets, food, burn, training } = data;
  const unit = units.weight;
  const isUs = unit === 'lb';
  const [width, height] = isUs ? [612, 792] : [595, 842]; // Letter or A4
  const sheet = paper(width, height);
  const days = dayNumber(to) - dayNumber(from) + 1;
  const weeks = Math.max(1, days / 7);
  const weight = (kg: number, decimals = 1) => `${show(convertWeight(kg, 'kg', unit), decimals)} ${unit}`;
  const now = trend.at(-1);
  const gained = now ? now.value - trend[0]!.value : 0;
  const gainedText = `${gained < 0 ? 'down' : 'up'} ${weight(Math.abs(gained))}`;
  const date = (day: Day) => englishDate(day, 'full', isUs);
  const start = from.slice(0, 4) === to.slice(0, 4) ? date(from).replace(/,? \d{4}$/, '') : date(from);
  const period = `${start} to ${date(to)}`;

  // ---------------------------------------------------------------- Who and when
  const title = 'Weight, food and training';
  sheet.y += 16;
  sheet.draw(drawText(title, margin, sheet.y, { size: 20, bold: true }));
  sheet.y += 4;
  const who = [
    name,
    about.sex,
    about.age === null ? null : `${about.age} years old`,
    about.heightCm === null ? null : showHeight(about.heightCm, units.height),
  ].filter(Boolean);
  if (who.length > 0) sheet.paragraph(capital(who.join(', ')), { size: 11, bold: name !== '' });
  sheet.paragraph(`${period}, ${count(days, 'day')}`, { size: 11 });

  // ---------------------------------------------------------------- What matters most
  const figures = [
    now && { value: weight(now.value), label: 'body weight', more: weighIns.length > 1 ? gainedText : '' },
    eaten && {
      value: `${tens(eaten.kcal)} kcal`,
      label: 'eaten a day',
      more: targets ? `target ${tens(targets.kcal)}` : '',
    },
    eaten && {
      value: `${show(eaten.protein)} g`,
      label: 'protein a day',
      more: now ? `${show(eaten.protein / now.value, 1)} g per kg of weight` : '',
    },
    burn && {
      value: `${tens(burn.kcal)} kcal`,
      label: 'burned a day',
      more: `likely ${tens(burn.low)} to ${tens(burn.high)}`,
    },
    training.workouts > 0 && {
      value: show(training.workouts / weeks, 1),
      label: 'workouts a week',
      more: training.minutes === null ? '' : `${show(training.minutes)} minutes each`,
    },
  ].filter((figure) => figure !== null && figure !== undefined && figure !== false);
  if (figures.length > 0) {
    sheet.y += 8;
    sheet.rule();
    figures.forEach(({ value, label, more }, i) => {
      const x = margin + (i * sheet.width) / figures.length;
      sheet.draw(
        drawText(value, x, sheet.y + 24, { size: 15, bold: true }),
        drawText(label, x, sheet.y + 37, { size: 9.5 }),
        drawText(more, x, sheet.y + 49, small),
      );
    });
    sheet.y += 50;
  }

  // ---------------------------------------------------------------- Body weight
  if (now) {
    const weekly = weeklyChange(weighIns);
    const goalKg = goal ? (Math.abs(goal.rate) / 100) * now.value : 0;
    const goalText = !goal
      ? ''
      : goal.rate === 0
        ? ' The goal is to stay at the same weight.'
        : ` The goal is to ${goal.rate > 0 ? 'gain' : 'lose'} ${Math.abs(goal.rate)}% of it a week, which is ${weight(goalKg)}.`;
    sheet.heading('Body weight', 150);
    sheet.paragraph(
      weighIns.length === 1
        ? `One weigh-in: ${weight(now.value)} on ${date(now.day)}.${goalText}`
        : `From ${weight(trend[0]!.value)} to ${weight(now.value)}, ${gainedText} or ${show((Math.abs(gained) / trend[0]!.value) * 100, 1)}%.` +
            (weekly === null ? '' : ` That’s about ${weight(Math.abs(weekly))} a week.`) +
            goalText,
    );
    if (weighIns.length > 1) {
      const inUnit = (points: typeof trend) =>
        points.map(({ day, value }) => ({ at: dayNumber(day) + 0.5, value: convertWeight(value, 'kg', unit) }));
      const [dots, line] = [inUnit(weighIns), inUnit(trend)];
      const all = [...dots, ...line].map(({ value }) => value);
      sheet.chart({ from, to, height: 84, low: Math.min(...all), high: Math.max(...all), isUs }, (x, y) => {
        const place = (points: typeof dots) => points.map(({ at, value }) => ({ x: x(at), y: y(value) }));
        return [drawDots(place(dots), days > 200 ? 0.9 : 1.6, steel), drawLine(place(line), { width: 1.4 })];
      });
      sheet.paragraph(
        `Each dot is one of ${show(weighIns.length)} weigh-ins. The line levels out the daily swings.`,
        small,
      );
    }
  }

  // ---------------------------------------------------------------- Measurements
  if (data.measurements.length > 0) {
    const length = lengthUnit(units.weight, units.height);
    const inOrder = [...allMeasures, ...new Set(data.measurements.map(({ kind }) => kind))];
    const kinds = [...new Set<string>(inOrder)].flatMap((kind) => {
      const own = data.measurements.filter((one) => one.kind === kind);
      return own.length > 0 ? [own] : [];
    });
    sheet.heading('Measurements', 60 + 14 * kinds.length);
    sheet.table(
      [
        { title: 'Measurement', width: 2.6, align: 'left' },
        { title: 'First', width: 3.6 },
        { title: 'Last', width: 3.6 },
        { title: 'Average', width: 2.2 },
        { title: 'Times', width: 0.8 },
      ],
      kinds.map((own) => {
        const [first, last] = [own[0]!, own.at(-1)!];
        // "Mar 5" is enough within a year. The period is at the top of the page.
        const style = from.slice(0, 4) === to.slice(0, 4) ? 'day' : 'short';
        const withDate = (one: Measurement) =>
          `${showMeasure(one, length, show)}, ${englishDate(one.day, style, isUs)}`;
        // Each number of a blood pressure gets its own, and lengths can be in different units.
        const middle = {
          ...first,
          value: average(own.map((one) => inUnit(one, one.value, first.unit === 'in' ? 'in' : 'cm')))!,
          second: average(own.flatMap(({ second }) => second ?? [])),
        };
        return [
          first.name,
          withDate(first),
          own.length > 1 ? withDate(last) : '',
          own.length > 2 ? showMeasure(middle, length, show) : '',
          show(own.length),
        ];
      }),
    );
  }

  // ---------------------------------------------------------------- Food
  if (eaten) {
    const left = data.daysLogged - food.length;
    const share = toPercent(eaten, macroKcal(eaten));
    const perKg = (value: number, decimals: number, of: string) =>
      now ? `${show(value / now.value, decimals)} ${of}` : '';
    const names = { protein: 'Protein', carbs: data.netCarbs ? 'Net carbs' : 'Carbs', fat: 'Fat' };
    sheet.heading('Food', 130);
    sheet.paragraph(
      `Food was logged on ${show(data.daysLogged)} of ${count(days, 'day')}.` +
        (left === 0
          ? ''
          : ` The averages leave out ${left === 1 ? 'one day that’s' : `${left} days that are`} so far from the usual that something is probably missing.`),
    );
    sheet.table(
      [
        { title: 'Average day', width: 3, align: 'left' },
        { title: 'Eaten', width: 2 },
        { title: 'Target', width: 2 },
        { title: 'Share of calories', width: 2 },
        { title: 'Per kg of body weight', width: 2.4 },
      ],
      [
        [
          'Calories',
          `${tens(eaten.kcal)} kcal`,
          targets ? `${tens(targets.kcal)} kcal` : '–',
          '',
          perKg(eaten.kcal, 0, 'kcal'),
        ],
        ...macros.map((macro) => [
          names[macro],
          `${show(eaten[macro])} g`,
          targets ? `${show(targets[macro])} g` : '–',
          `${show(share[macro])}%`,
          perKg(eaten[macro], 1, 'g'),
        ]),
      ],
    );
    sheet.y += 4;
    // Bars go back from the last day, so the newest one is never cut short.
    const size = days <= 35 ? 1 : days <= 366 * 2 ? 7 : 28;
    const end = dayNumber(to) + 1;
    const bars = [...groupBy(food, ({ day }) => String(Math.floor((end - 1 - dayNumber(day)) / size)))].map(
      ([key, all]) => {
        const last = end - Number(key) * size;
        const target = average(all.flatMap(({ target }) => target ?? []));
        return {
          from: Math.max(dayNumber(from), last - size),
          to: last,
          kcal: average(all.map(({ kcal }) => kcal))!,
          target,
        };
      },
    );
    const hasTarget = bars.some(({ target }) => target !== null);
    const high = Math.max(...bars.flatMap(({ kcal, target }) => [kcal, target ?? 0]));
    sheet.chart({ from, to, height: 66, low: 0, high, isUs }, (x, y) => [
      ...bars.map((bar) =>
        drawBox(x(bar.from) + 1, y(bar.kcal), x(bar.to) - x(bar.from) - 2, y(0) - y(bar.kcal), steel),
      ),
      ...bars.flatMap(
        ({ from, to, target }) =>
        target === null ? [] : drawLine([{ x: x(from), y: y(target) }, { x: x(to), y: y(target) }], { width: 1.2 }), // prettier-ignore
      ),
    ]);
    sheet.paragraph(
      `Calories${size === 1 ? ' of each day' : `, the average day of each ${size === 7 ? 'week' : 'four weeks'}`}.` +
        (hasTarget ? ' The black lines are the target.' : ''),
      small,
    );
  }

  // ---------------------------------------------------------------- Burn
  if (burn) {
    sheet.heading('Energy burned', 34);
    sheet.paragraph(
      `About ${tens(burn.kcal)} kcal a day, exercise included. Two times out of three, the real number is between ${tens(burn.low)} and ${tens(burn.high)}. ` +
        (burn.days <= checkDays
          ? 'So far it goes mostly by an equation for this age, size and activity. It takes about four weeks of food and weigh-ins to do better.'
          : `It’s worked out from the food and how body weight moved. An equation for this age, size and activity says ${tens(burn.equation)}.`),
    );
  }

  // ---------------------------------------------------------------- Training
  if (training.workouts > 0) {
    const { workouts, minutes, lifts, muscles } = training;
    sheet.heading('Training', 120);
    sheet.paragraph(
      `${count(workouts, 'workout')} in ${count(Math.round(weeks), 'week')}, or ${show(workouts / weeks, 1)} a week.` +
        (minutes === null
          ? ''
          : ` ${workouts === 1 ? 'It took' : 'They took'} ${show(minutes)} minutes${workouts === 1 ? '' : ' on average'}, ` +
            `which makes ${show(Math.round((minutes * workouts) / weeks / 5) * 5)} minutes a week.`),
    );
    sheet.table(
      [
        { title: 'Exercise', width: 4, align: 'left' },
        { title: 'Workouts', width: 1.2 },
        { title: 'Sets', width: 1 },
        { title: 'Best set', width: 1.8 },
        { title: 'One-rep max, first to last', width: 2.6 },
      ],
      lifts.map(({ name, tracking, workouts, sets, best, from, to }) => [
        name,
        show(workouts),
        show(sets),
        showSet(tracking, best, units),
        from === null || to === null ? '' : `${show(convertWeight(from, 'kg', unit))} to ${weight(to, 0)}`,
      ]),
    );
    if (muscles.length > 0) {
      const list = muscles.map(({ muscle, sets }) => `${muscle} ${show(sets / weeks, sets / weeks < 10 ? 1 : 0)}`);
      sheet.y += 4;
      sheet.paragraph(
        `Sets a week for each muscle: ${list.join(', ')}. A muscle that only helps gets half a set.`,
        small,
      );
    }
  }

  // ---------------------------------------------------------------- The rest of the food
  if (eaten && data.nutrients.length > 0) {
    sheet.heading('What else was in the food', 120);
    sheet.table(
      [
        { title: 'Average day', width: 3, align: 'left' },
        { title: 'Eaten', width: 2 },
        { title: 'US Daily Value', width: 2 },
        { title: 'Known for this share of the calories', width: 4 },
      ],
      data.nutrients.map(({ code, name, unit, amount, known }) => {
        const [of, decimals] = [unit === 'ug' ? 'mcg' : unit, amount < 10 ? 1 : 0];
        const daily = dailyValues[code];
        return [name, `${show(amount, decimals)} ${of}`, daily ? `${show(daily)} ${of}` : '–', `${show(known * 100)}%`];
      }),
    );
    sheet.paragraph(
      'Not every label lists everything. Where the last number is low, the real amount is higher.',
      small,
    );
  }
  if (eaten && data.topFoods.length > 0) {
    sheet.heading('Where most calories came from', 100);
    sheet.table(
      [
        { title: 'Food', width: 6, align: 'left' },
        { title: 'Times', width: 1 },
        { title: 'On average, a day', width: 2 },
        { title: 'Share of calories', width: 2 },
      ],
      data.topFoods.map(({ name, brand, times, kcal }) => [
        brand ? `${name}, ${brand}` : name,
        show(times),
        `${tens(kcal)} kcal`,
        `${show((kcal / eaten.kcal) * 100)}%`,
      ]),
    );
  }

  // ---------------------------------------------------------------- How far to trust it
  sheet.heading('About these numbers', 50);
  const notes = [
    'Everything here was logged by the person themselves in OpenFitness, a free app. Nobody has checked it, and it isn’t medical advice.',
    eaten &&
      'What’s in the food comes from USDA FoodData Central, from product labels, from Open Food Facts, or was typed in, and people often log less than they eat.',
    eaten && data.nutrients.length > 0 && 'Daily Values are the FDA’s, for 2,000 calories a day.',
    training.lifts.some(({ from }) => from !== null) &&
      'The one-rep max is an estimate from sets of up to 12, by Epley’s formula.',
    'More on how it works: github.com/JAEKts/OpenFitness/blob/main/docs/how-it-works.md',
  ];
  sheet.paragraph(notes.filter(Boolean).join(' '), small);

  const made = [name, period, 'logged in OpenFitness'].filter(Boolean).join(', ');
  return { title: name ? `${title}, ${name}` : title, width, height, pages: sheet.finish(made) };
}
