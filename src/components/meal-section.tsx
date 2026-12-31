import { Pressable, StyleSheet, View } from 'react-native';

import { actionWidth, SectionHead } from '@/components/section-head';
import { Button, Icon, Rule, Txt } from '@/components/ui';
import { addTotals, type Entry } from '@/db/diary';
import { later, type Meal, mealInText } from '@/db/meals';
import { showTime } from '@/lib/clock';
import { eaten } from '@/lib/left';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { shortAmount } from '@/lib/portions';
import { unbroken } from '@/lib/text';
import { useLogTarget } from '@/state/log-target';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

type Props = {
  meal: Meal;
  entries: Entry[];
  /** The entries that are picked, by id. Null while nothing is being picked. */
  picked: string[] | null;
  onPick: (ids: string[]) => void;
};

/**
 * One meal on Today with its foods. Its total is only there when it adds something up. A tap on its name adds to it, and
 * holding a food starts picking several.
 */
export function MealSection({ meal, entries, picked, onPick }: Props) {
  const { setMealId } = useLogTarget();
  const { eatenTimes } = useSettings();
  const { kcal } = addTotals(entries);
  // By the clock, with the ones that have no time at the end.
  const inOrder = eatenTimes
    ? [...entries].sort((a, b) => (a.eatenAt ?? '~').localeCompare(b.eatenAt ?? '~'))
    : entries;
  const isLater = meal.id === later.id;
  const all = `all ${isLater ? 'without a meal' : `of ${mealInText(meal.name)}`}`;
  const total = eaten(kcal);
  const ids = entries.map(({ id }) => id);
  const isAll = picked !== null && ids.length > 0 && ids.every((id) => picked.includes(id));
  return (
    <>
      <View style={styles.section}>
        <SectionHead
          title={meal.name}
          value={entries.length > 1 ? total.number : null}
          spoken={`${total.spoken} calories`}
          {...(picked === null
            ? {
                action: `Add food to ${isLater ? 'sort later' : mealInText(meal.name)}`,
                onPress: () => {
                  setMealId(meal.id);
                  openPage('/add-food');
                },
              }
            : {
                icon: isAll ? 'checkbox' : 'square-outline',
                action: `${isAll ? 'Unpick' : 'Pick'} ${all}`,
                onPress: () =>
                  onPick(isAll ? picked.filter((id) => !ids.includes(id)) : [...new Set([...picked, ...ids])]),
              })}
        />
        {inOrder.map((entry) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            isPicked={picked === null ? null : picked.includes(entry.id)}
            onToggle={() =>
              onPick(
                picked?.includes(entry.id) ? picked.filter((id) => id !== entry.id) : [...(picked ?? []), entry.id],
              )
            }
          />
        ))}
        {isLater && picked === null && (
          <Button look="outlined" label="Sort into meals" onPress={() => openPage('/sort-food')} />
        )}
      </View>
      <Rule />
    </>
  );
}

/** `isPicked` is null while nothing is being picked. */
function EntryRow({ entry, isPicked, onToggle }: { entry: Entry; isPicked: boolean | null; onToggle: () => void }) {
  const theme = useTheme();
  const { eatenTimes } = useSettings();
  const { id, name, kcal, eatenAt, repeats } = entry;
  const detail = [shortAmount(name, entry), eatenTimes && eatenAt && showTime(eatenAt)].filter(Boolean).join(', ');
  const calories = kcal === null ? 'calories unknown' : `${showNumber(kcal)} calories`;
  return (
    <Pressable
      accessibilityRole={isPicked === null ? 'button' : 'checkbox'}
      aria-checked={isPicked ?? undefined}
      accessibilityLabel={[name, detail, calories, repeats === 1 && 'repeats'].filter(Boolean).join(', ')}
      accessibilityHint={isPicked === null ? 'Hold it to pick several' : undefined}
      onPress={() => (isPicked === null ? openPage({ pathname: '/amount', params: { entry: id } }) : onToggle())}
      onLongPress={onToggle}
      style={({ pressed }) => [styles.entry, pressed && styles.pressed]}>
      <Txt style={styles.grow}>
        {name}
        <Txt kind="small" quiet>
          {'  '}
          {detail.length > 20 ? detail : unbroken(detail)}
        </Txt>
      </Txt>
      {repeats === 1 && <Icon name="repeat" size={16} color={theme.quiet} />}
      <Txt style={styles.number}>{kcal === null ? '–' : showNumber(kcal)}</Txt>
      {isPicked !== null && (
        <View style={styles.action}>
          <Icon name={isPicked ? 'checkbox' : 'square-outline'} size={24} color={isPicked ? theme.ink : theme.quiet} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { paddingVertical: 4 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 6 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
  action: { width: actionWidth, alignItems: 'flex-end' },
  pressed: { opacity: 0.6 },
});
