import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card, Rows } from '@/components/card';
import { NumberBox } from '@/components/number-box';
import { Section } from '@/components/section';
import { Big, big, Button, Choice, FieldRow, Header, Icon, IconButton, Page, Txt } from '@/components/ui';
import { getAbout, getWeightUnit } from '@/db/profile';
import { changeSettings } from '@/db/settings';
import { addWater, getDrinks, removeWater, restoreWater } from '@/db/water';
import { clockTime, type Day, dayInText, today } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { showNumber } from '@/lib/numbers';
import { fromMl, glasses, glassOf, goalOf, showWater, toMl, usualWater, waterUnit } from '@/lib/water';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
import { say } from '@/state/toast';
import { corner, useTheme } from '@/theme';

/** What you drank on a day, how much a glass is, and the goal. */
export default function WaterPage() {
  const { day = today() } = useLocalSearchParams<{ day?: Day }>();
  const theme = useTheme();
  const save = useSave();
  const settings = useSettings();
  const { drinks, unit, sex } = useQuery(
    ({ db }) => ({ drinks: getDrinks(db, day), unit: getWeightUnit(db), sex: getAbout(db, day).sex }),
    [day],
  );
  const ml = drinks.reduce((sum, drink) => sum + drink.ml, 0);
  const goal = goalOf(settings, sex);
  const glass = glassOf(settings, unit);
  const round = (value: number) => Math.round(fromMl(value, unit));
  const sizes = [...new Set([...glasses[unit], round(glass)])].sort((a, b) => a - b);

  function add() {
    save(({ db }) => addWater(db, day, glass));
    buzz();
  }
  function remove(id: string, amount: number) {
    save(({ db }) => removeWater(db, id));
    say(`Removed ${showWater(amount, unit)}`, () => save(({ db }) => restoreWater(db, id)));
  }

  return (
    <Page header={<Header back title={day === today() ? 'Water' : `Water, ${dayInText(day)}`} />}>
      <View accessible style={styles.total}>
        <Big size={big.number}>{showNumber(round(ml))}</Big>
        <Txt quiet>of {showWater(goal, unit)}</Txt>
      </View>
      <View style={[styles.track, { backgroundColor: theme.line }]}>
        <View
          style={[
            styles.fill,
            { width: `${Math.min(1, ml / goal) * 100}%`, backgroundColor: ml >= goal ? theme.green : theme.ink },
          ]}
        />
      </View>
      <Section title="One glass or bottle">
        <Card>
          <Choice
            options={sizes.map((size) => ({ value: String(size), label: `${showNumber(size)} ${waterUnit(unit)}` }))}
            value={String(round(glass))}
            onChange={(size) => save(({ db }) => changeSettings(db, { waterGlass: String(toMl(Number(size), unit)) }))}
          />
          <Button icon="add" label={`Add ${showWater(glass, unit)}`} onPress={add} />
        </Card>
      </Section>
      {drinks.length > 0 && (
        <Section title={day === today() ? 'So far today' : 'On this day'}>
          <Rows>
            {drinks.map((drink) => (
              <View key={drink.id} style={styles.drink}>
                <Icon name="water-outline" size={20} color={theme.quiet} />
                <Txt style={styles.grow}>{showWater(drink.ml, unit)}</Txt>
                {day === today() && <Txt quiet>{clockTime(drink.at)}</Txt>}
                <IconButton
                  label={`Remove ${showWater(drink.ml, unit)}`}
                  icon="close"
                  color={theme.quiet}
                  onPress={() => remove(drink.id, drink.ml)}
                />
              </View>
            ))}
          </Rows>
        </Section>
      )}
      <Section title="Goal for a day">
        <Card>
          <FieldRow label="Goal" unit={waterUnit(unit)}>
            <NumberBox
              kind="whole"
              label={`Goal in ${unit === 'lb' ? 'fluid ounces' : 'milliliters'}`}
              value={round(goal)}
              onChange={(value) => {
                if (value) save(({ db }) => changeSettings(db, { waterGoal: String(toMl(value, unit)) }));
              }}
              style={styles.box}
            />
          </FieldRow>
          {settings.waterGoal === null ? (
            <Txt kind="small" quiet>
              That’s what {sex === 'female' ? 'women' : sex === 'male' ? 'men' : 'people'} who drink enough usually
              drink, next to the water in their food. Thirst is a good guide too.
            </Txt>
          ) : (
            <Button
              look="tonal"
              label={`Back to the usual ${showWater(usualWater(sex), unit)}`}
              onPress={() => save(({ db }) => changeSettings(db, { waterGoal: null }))}
            />
          )}
        </Card>
      </Section>
    </Page>
  );
}

const styles = StyleSheet.create({
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  track: { height: 8, borderRadius: corner.mark, overflow: 'hidden' },
  fill: { height: 8, borderRadius: corner.mark },
  drink: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, marginRight: -12 },
  grow: { flex: 1 },
  box: { width: 96 },
});
