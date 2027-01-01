import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, type TextInputInstance, View } from 'react-native';

import { Card } from '@/components/card';
import { useLeaveGuard } from '@/components/leave-guard';
import { NumberBox } from '@/components/number-box';
import { Section } from '@/components/section';
import { Sheet } from '@/components/sheet';
import { TextBox } from '@/components/text-box';
import { Button, CheckRow, Choice, Header, Notices, Page, Txt } from '@/components/ui';
import { getFood, newestVersion } from '@/db/foods';
import { daysLoggedBefore, getNutrients, insertFood, type NewFood, removeFood, replaceFood } from '@/db/own-foods';
import { readBarcode, showBarcode } from '@/lib/barcode';
import { today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { labelLines, misfitText, moreLabelLines, tooMuchText } from '@/lib/label';
import { useQuery, useSave } from '@/state/database';
import { between, isLarge, useZoom } from '@/theme';

/**
 * A new food, with what's known about it already. Or a `food` that gets changed, with `earlier` when
 * that starts from a day gone by.
 */
type Params = { food?: string; barcode?: string; name?: string; brand?: string; recipe?: string; earlier?: 'yes' };
type Values = Partial<Record<number, number | null>>;

/** "bar" becomes "1 bar", since every portion starts with how many. */
const portionName = (text: string) => {
  const name = text.trim().replace(/\s+/g, ' ');
  return name === '' ? '1 serving' : /^\d/.test(name) ? name : `1 ${name}`;
};

/** Copies a nutrition label, in the order it's printed. */
export default function FoodForm() {
  const params = useLocalSearchParams<Params>();
  const save = useSave();
  const loaded = useQuery(
    ({ db, ref }) => {
      const id = params.food === undefined ? null : newestVersion(db, params.food);
      const food = id === null ? null : getFood(db, ref, id);
      return {
        food,
        nutrients: food ? getNutrients(db, food.id) : new Map<number, number>(),
        earlierDays: food ? daysLoggedBefore(db, food.id, today()) : 0,
      };
    },
    [params.food],
  );
  // Saving makes a new version. The page keeps the one it opened with until it's gone.
  const [{ food, nutrients, earlierDays }] = useState(loaded);
  const portion = food?.portions[0];
  const firstAmount = food?.unit === 'serving' ? 1 : (portion?.amount ?? 100);

  const [name, setName] = useState(food?.name ?? params.name ?? '');
  const [brand, setBrand] = useState(food?.brand ?? params.brand ?? '');
  const [barcode, setBarcode] = useState(() => {
    const known = food?.barcode ?? params.barcode;
    return known ? showBarcode(known) : '';
  });
  const [basis, setBasis] = useState<'serving' | '100'>(food && !portion ? '100' : 'serving');
  const [serving, setServing] = useState(portion?.name ?? '');
  const [size, setSize] = useState(food?.unit === 'serving' ? null : (portion?.amount ?? null));
  const [unit, setUnit] = useState<'g' | 'ml'>(food?.unit === 'ml' ? 'ml' : 'g');
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries([...nutrients].map(([code, per100]) => [code, (per100 * firstAmount) / 100])),
  );
  const [everyDay, setEveryDay] = useState(params.earlier === 'yes');
  const [removing, setRemoving] = useState(false);
  const [showMore, setShowMore] = useState(false);

  // A label is a lot of typing, so leaving halfway has to be on purpose.
  const { leave, question } = useLeaveGuard([name, brand, barcode, basis, serving, size, unit, values]);

  /** The boxes from top to bottom, so the keyboard's button can go through them without scrolling. */
  const boxes = useRef<(TextInputInstance | null)[]>([]);
  const goTo = (place: number) => boxes.current[place]?.focus();

  const isOwn = food?.kind === 'custom';
  const weight = size !== null && size > 0 ? size : null;
  const code = barcode.trim() === '' ? null : readBarcode(barcode);
  const wrongCode = barcode.trim() !== '' && code === null;
  /** What the numbers on the label are for, in the food's own unit. */
  const amount = basis === '100' ? 100 : (weight ?? 1);
  const value = (nutrient: number) => values[nutrient] ?? null;
  const macros = { kcal: value(208), protein: value(203), carbs: value(205), fibre: value(291), fat: value(204) };
  const isSolid = basis === '100' || weight !== null;
  const notes = [isSolid ? tooMuchText(macros, amount, unit) : null, misfitText(macros)].filter(
    (note) => note !== null,
  );
  const missing = [name.trim() === '' && 'a name', macros.kcal === null && 'the calories'].filter(Boolean);
  const canSave = missing.length === 0 && !wrongCode;
  const lines = showMore ? [...labelLines, ...moreLabelLines] : labelLines;
  const filled = moreLabelLines.filter(({ code }) => value(code) !== null).length;
  const moreLabel = `The rest of the label${filled > 0 ? `, ${filled} filled in` : ''}`;

  function confirm() {
    if (!canSave) return;
    const label = { name: portionName(serving), amount: weight ?? 1 };
    const made: NewFood = {
      kind: 'custom',
      name: name.trim(),
      brand: brand.trim() || null,
      barcode: code,
      unit: basis === '100' || weight !== null ? unit : 'serving',
      source: 'user',
      serving: basis === '100' && weight === null ? null : label,
      per100: new Map(
        Object.entries(values).flatMap(([nutrient, value]): [number, number][] =>
          value == null ? [] : [[Number(nutrient), (value * 100) / amount]],
        ),
      ),
    };
    const id = save(({ db }) => (food ? replaceFood(db, food.id, made, today(), everyDay) : insertFood(db, made)));
    // A new food is there to be eaten. A changed one takes you back to where you were.
    leave(() =>
      food
        ? goBack()
        : router.replace({
            pathname: '/amount',
            params: { food: id, ...(params.recipe && { recipe: params.recipe }) },
          }),
    );
  }

  return (
    <Page
      header={<Header back title={!food ? 'Type in a label' : isOwn ? 'Change this food' : 'Correct the numbers'} />}>
      <Card>
        <Field label="Name">
          <TextBox
            ref={(box) => {
              boxes.current[0] = box;
            }}
            onNext={() => goTo(1)}
            label="Name"
            value={name}
            onChange={setName}
            autoFocus={name === ''}
            autoCapitalize="sentences"
            maxLength={100}
            style={styles.wide}
          />
        </Field>
        <Field label="Brand">
          <TextBox
            ref={(box) => {
              boxes.current[1] = box;
            }}
            onNext={() => goTo(2)}
            label="Brand"
            value={brand}
            onChange={setBrand}
            placeholder="Optional"
            autoCapitalize="words"
            maxLength={60}
            style={styles.wide}
          />
        </Field>
        <Field label="Barcode">
          <TextBox
            ref={(box) => {
              boxes.current[2] = box;
            }}
            onNext={() => goTo(3)}
            label="Barcode"
            value={barcode}
            onChange={setBarcode}
            placeholder="Optional"
            keyboardType="number-pad"
            maxLength={20}
            style={styles.wide}
          />
        </Field>
        {wrongCode && <Txt>That isn’t a whole barcode. Check the digits, or leave it empty.</Txt>}
      </Card>

      <Section title="The numbers are for">
        <Card>
          <Choice
            options={[
              { value: 'serving', label: 'One serving' },
              { value: '100', label: `100 ${unit}` },
            ]}
            value={basis}
            onChange={setBasis}
          />
          <Field label="Serving size">
            <TextBox
              ref={(box) => {
                boxes.current[3] = box;
              }}
              onNext={() => goTo(4)}
              label="Serving size"
              value={serving}
              onChange={setServing}
              placeholder="1 bar, 2/3 cup"
              autoCapitalize="none"
              maxLength={40}
              style={styles.wide}
            />
          </Field>
          <Field label={unit === 'g' ? 'Weight' : 'Volume'} isLong>
            <NumberBox
              ref={(box) => {
                boxes.current[4] = box;
              }}
              onNext={() => goTo(5)}
              label={unit === 'g' ? 'Grams in a serving' : 'Milliliters in a serving'}
              value={size}
              onChange={setSize}
              style={styles.box}
            />
            <Choice
              options={[
                { value: 'g', label: 'g' },
                { value: 'ml', label: 'ml' },
              ]}
              value={unit}
              onChange={setUnit}
            />
          </Field>
          <Txt kind="small" quiet>
            {weight !== null
              ? `You can log it by the serving or in ${unit === 'g' ? 'grams' : 'milliliters'}.`
              : 'Labels have it in parentheses after the serving size. Without it, you can only log it by the serving.'}
          </Txt>
        </Card>
      </Section>

      <Card>
        {lines.map((line, i) => (
          <Field key={line.code} label={line.name} isPart={'part' in line}>
            <NumberBox
              ref={(box) => {
                boxes.current[5 + i] = box;
              }}
              onNext={i < lines.length - 1 ? () => goTo(6 + i) : undefined}
              label={`${line.name} in ${line.unit}`}
              value={value(line.code)}
              onChange={(next) => setValues({ ...values, [line.code]: next })}
              style={styles.box}
            />
            <Txt aria-hidden quiet style={styles.unit}>
              {line.unit}
            </Txt>
          </Field>
        ))}
        {!showMore && <Button look="plain" label={moreLabel} onPress={() => setShowMore(true)} />}
        <Notices>
          {notes.map((note) => (
            <Txt key={note}>{note}</Txt>
          ))}
        </Notices>
        <Txt kind="small" quiet>
          Only the calories have to be filled in. What you leave empty counts as unknown, not as zero.
        </Txt>
      </Card>

      <View style={styles.actions}>
        {earlierDays > 0 && (
          <CheckRow
            label={`Also change the ${earlierDays === 1 ? 'earlier day' : `${earlierDays} earlier days`} you logged it`}
            detail="For numbers that were wrong. If the food itself changed, leave this off."
            checked={everyDay}
            onChange={setEveryDay}
          />
        )}
        {missing.length > 0 && <Txt quiet>It still needs {missing.join(' and ')}.</Txt>}
        <Button label={food ? 'Save changes' : 'Save food'} disabled={!canSave} onPress={confirm} />
        {isOwn && (
          <Button look="tonal" icon="trash-outline" label="Remove from my foods" onPress={() => setRemoving(true)} />
        )}
      </View>

      <Sheet
        open={removing}
        onClose={() => setRemoving(false)}
        title={`Remove ${name.trim() || 'this food'}?`}
        text="Days and recipes that have it keep it. You just won’t find it in the lists or by its barcode anymore.">
        <Button
          icon="trash-outline"
          label="Remove it"
          onPress={() => {
            setRemoving(false);
            save(({ db }) => removeFood(db, food!.id));
            leave(() => router.dismissAll());
          }}
        />
        <Button look="tonal" label="Keep it" onPress={() => setRemoving(false)} />
      </Sheet>
      {question}
    </Page>
  );
}

type FieldProps = {
  label: string;
  isPart?: boolean;
  /** There's more than a box behind it, which a narrow phone has no room for. */
  isLong?: boolean;
  children: ReactNode;
};

function Field({ label, isPart = false, isLong = false, children }: FieldProps) {
  const isNarrow = useWindowDimensions().width < 360;
  const isTall = isLarge(useZoom()) || (isLong && isNarrow);
  return (
    <View style={[styles.field, isTall && styles.tall]}>
      <Txt style={[isTall ? styles.over : styles.grow, isPart && styles.part]}>{label}</Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  // With large text, there's no room for a label beside its box.
  tall: { flexWrap: 'wrap', rowGap: 4 },
  over: { flexBasis: '100%' },
  // Fiber and sugars are a part of the carbs above them, and indented like on the label.
  part: { paddingLeft: 16 },
  wide: { flex: 2.4 },
  box: { width: 96 },
  unit: { minWidth: 32 },
  actions: { gap: between, paddingTop: 8 },
});
