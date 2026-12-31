import { useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance, View } from 'react-native';

import { useLeaveGuard } from '@/components/leave-guard';
import { NumberBox } from '@/components/number-box';
import { planFits, TrainingDays } from '@/components/training-days';
import { Button, Choice, Header, Page, Rule, Txt } from '@/components/ui';
import { getWeighIn, lastWeighIn } from '@/db/body';
import { getNetCarbs, getWeightUnit, setNetCarbs } from '@/db/profile';
import { getTargets, hasOwnTargets, setTargets } from '@/db/targets';
import { getTrainingPlan, setTrainingPlan, usualTrainingDays } from '@/db/training-plan';
import { today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import {
  type Grams,
  kcalPerGram,
  type Macro,
  macroColour,
  macroKcal,
  macroName,
  macros,
  proteinIsCapped,
  suggestMacros,
  toGrams,
  toPercent,
} from '@/lib/macros';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { convertWeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { say } from '@/state/toast';
import { useTheme } from '@/theme';

const each = (grams: Grams, change: (value: number, macro: Macro) => number): Grams => ({
  protein: change(grams.protein, 'protein'),
  carbs: change(grams.carbs, 'carbs'),
  fat: change(grams.fat, 'fat'),
});
const tenths = (value: number) => Math.round(value * 10) / 10;

/** The calories and macros to aim for each day. A change counts from today, not for days gone by. */
export default function TargetsPage() {
  const theme = useTheme();
  const save = useSave();
  const { saved, savedNet, weighIn, unit, savedPlan, usualDays } = useQuery(
    ({ db }) => ({
      saved: getTargets(db, today()),
      savedNet: getNetCarbs(db),
      weighIn: getWeighIn(db, today()) ?? lastWeighIn(db, today()),
      unit: getWeightUnit(db),
      savedPlan: getTrainingPlan(db, today()),
      usualDays: usualTrainingDays(db, today()),
    }),
    [],
  );
  const [kcal, setKcal] = useState(saved?.kcal ?? null);
  const [by, setBy] = useState<'grams' | 'percent'>('grams');
  /** The macros in grams or percent, or null until they're changed by hand. */
  const [own, setOwn] = useState<Grams | null>(saved && { protein: saved.protein, carbs: saved.carbs, fat: saved.fat });
  const [net, setNet] = useState(savedNet);
  const [plan, setPlan] = useState(savedPlan ?? { weekdays: usualDays, extra: 200 });
  const [hasPlan, setHasPlan] = useState(savedPlan !== null);
  const boxes = useRef<Partial<Record<Macro, TextInputInstance | null>>>({});
  const { leave, question } = useLeaveGuard([kcal, own, net, hasPlan && plan]);

  const energy = kcal ?? 0;
  const weightKg = weighIn && convertWeight(weighIn.value, weighIn.unit, 'kg');
  const suggested = suggestMacros(energy, weightKg);
  const shown = own ?? (by === 'grams' ? suggested : each(toPercent(suggested, energy), Math.round));
  const grams = by === 'grams' ? shown : toGrams(shown, energy);
  const left = Math.round(energy - macroKcal(grams));
  const adjusted = Math.max(0, grams.carbs + left / kcalPerGram.carbs);
  const carbsName = macroName('carbs', net);

  function change(next: 'grams' | 'percent') {
    if (own) setOwn(each(next === 'grams' ? grams : toPercent(grams, energy), tenths));
    setBy(next);
  }

  return (
    <Page header={<Header back title="Daily targets" />}>
      <View style={styles.section}>
        <View style={styles.energy}>
          <NumberBox
            kind="whole"
            label="Calories a day"
            value={kcal}
            onChange={setKcal}
            size={40}
            autoFocus={saved === null}
            style={styles.energyBox}
          />
          <Txt aria-hidden kind="section" quiet>
            kcal a day
          </Txt>
        </View>
        <Txt quiet>
          {energy === 0
            ? 'What you want to eat each day. Next, share it out between protein, carbs and fat.'
            : hasPlan
              ? 'The average day, from today until you change it.'
              : 'The same every day, from today until you change it.'}
        </Txt>
        <Button
          look="plain"
          icon="calculator-outline"
          label={saved ? 'Work it out again' : 'Work it out for me'}
          onPress={() => openPage('/setup')}
        />
      </View>

      {energy > 0 && (
        <>
          <Rule />
          <View style={styles.section}>
            <Choice
              options={[
                { value: 'grams', label: 'Grams' },
                { value: 'percent', label: 'Percent' },
              ]}
              value={by}
              onChange={change}
            />
            {macros.map((macro, i) => (
              <View key={macro} style={styles.line}>
                <View
                  style={[
                    styles.plate,
                    { backgroundColor: theme[macroColour[macro]] },
                    macro === 'fat' && { borderWidth: 1, borderColor: theme.yellowEdge },
                  ]}
                />
                <Txt style={styles.grow}>{macroName(macro, net)}</Txt>
                <NumberBox
                  ref={(box) => {
                    boxes.current[macro] = box;
                  }}
                  label={`${macroName(macro, net)} in ${by}`}
                  value={tenths(shown[macro])}
                  onChange={(value) => setOwn({ ...shown, [macro]: value ?? 0 })}
                  onNext={i < macros.length - 1 ? () => boxes.current[macros[i + 1]!]?.focus() : undefined}
                  style={styles.box}
                />
                <Txt aria-hidden quiet style={styles.unit}>
                  {by === 'grams' ? 'g' : '%'}
                </Txt>
                <Txt
                  quiet
                  accessibilityLabel={
                    by === 'grams'
                      ? `${Math.round(toPercent(grams, energy)[macro])}% of your calories`
                      : `${showNumber(grams[macro])} grams`
                  }
                  style={styles.other}>
                  {by === 'grams' ? `${Math.round(toPercent(grams, energy)[macro])}%` : `${showNumber(grams[macro])} g`}
                </Txt>
              </View>
            ))}
            {Math.abs(left) <= Math.max(12, energy * 0.01) ? (
              <Txt quiet>These add up to your calories.</Txt>
            ) : (
              <View>
                <Txt>
                  {left > 0
                    ? `${showNumber(left)} kcal still to share out.`
                    : `These add up to ${showNumber(-left)} kcal more than your calories.`}
                </Txt>
                <Button
                  look="plain"
                  label={`Set ${carbsName.toLowerCase()} to ${showNumber(adjusted)} g`}
                  onPress={() => {
                    const next = { ...grams, carbs: Math.round(adjusted) };
                    setOwn(by === 'grams' ? next : each(toPercent(next, energy), tenths));
                  }}
                />
              </View>
            )}
            {own === null && (
              <Txt quiet>
                A starting point:{' '}
                {weightKg === null
                  ? 'a quarter from protein'
                  : proteinIsCapped(energy, weightKg)
                    ? '35% from protein'
                    : `${unit === 'kg' ? '1.6 g of protein for each kilogram' : '0.7 g of protein for each pound'} you weigh`}
                , 30% from fat, and the rest from carbs. Change what you like.
              </Txt>
            )}
          </View>
          <Rule />
          <TrainingDays
            targets={{ kcal: energy, ...each(grams, tenths) }}
            carbsName={carbsName.toLowerCase()}
            isOn={hasPlan}
            onSwitch={setHasPlan}
            plan={plan}
            onChange={setPlan}
          />
          <Rule />
          <View style={styles.section}>
            <Txt kind="section" heading>
              Count carbs as
            </Txt>
            <Choice
              options={[
                { value: 'all', label: 'All carbs' },
                { value: 'net', label: 'Net carbs' },
              ]}
              value={net ? 'net' : 'all'}
              onChange={(next) => setNet(next === 'net')}
            />
            <Txt quiet>Net carbs leave out fiber. This changes how carbs are shown everywhere in the app.</Txt>
          </View>
        </>
      )}

      <View style={styles.actions}>
        <Button
          label="Save targets"
          disabled={energy <= 0 || (hasPlan && !planFits(plan, energy))}
          onPress={() => {
            save(({ db }) => {
              setTargets(db, today(), { kcal: energy, ...each(grams, tenths) });
              setNetCarbs(db, net);
              setTrainingPlan(db, today(), hasPlan ? plan : null);
            });
            leave(goBack);
          }}
        />
        {saved && (
          <Button
            look="outlined"
            label="Stop using targets"
            onPress={() => {
              const source = save(({ db }) => {
                const isOwn = hasOwnTargets(db, today());
                setTargets(db, today(), null);
                return isOwn ? 'user' : 'auto';
              });
              say('Today goes without targets now', () => save(({ db }) => setTargets(db, today(), saved, source)));
              leave(goBack);
            }}
          />
        )}
      </View>
      {question}
    </Page>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14, paddingVertical: 18 },
  energy: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  energyBox: { flex: 1, minHeight: 72 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  plate: { width: 8, height: 34, borderRadius: 3, marginRight: 4 },
  grow: { flex: 1 },
  box: { width: 92 },
  unit: { minWidth: 20 },
  other: { minWidth: 56, textAlign: 'right', fontVariant: ['tabular-nums'] },
  actions: { gap: 12, paddingTop: 6 },
});
