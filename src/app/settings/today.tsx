import { StyleSheet, View } from 'react-native';

import { CheckRow, Header, IconButton, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { allNutrients } from '@/db/nutrients';
import { changeSettings } from '@/db/settings';
import { openPage } from '@/lib/open-page';
import { pinned } from '@/lib/settings';
import { allParts, partNames, partsOf, type TodayPart, toSetting } from '@/lib/today-parts';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

/** What Today shows under the calories, and in what order. */
export default function TodaySettings() {
  const save = useSave();
  const { todayParts, onToday } = useSettings();
  const nutrients = useQuery(
    ({ db }) =>
      allNutrients(db)
        .filter(({ code }) => pinned(onToday).includes(code))
        .map(({ name }) => name),
    [onToday],
  );
  const shown = partsOf(todayParts);
  const change = (parts: TodayPart[]) => save(({ db }) => changeSettings(db, { todayParts: toSetting(parts) }));

  function move(part: TodayPart, by: 1 | -1) {
    const at = shown.indexOf(part);
    const next = [...shown];
    [next[at], next[at + by]] = [next[at + by]!, next[at]!];
    change(next);
  }

  return (
    <Page header={<Header back title="Today" />}>
      <Txt quiet>Your calories and macros are always at the top. Pick what comes below them, and in what order.</Txt>
      <View style={styles.list}>
        {allParts(todayParts).map((part) => {
          const at = shown.indexOf(part);
          return (
            <View key={part} style={styles.row}>
              <View style={styles.grow}>
                <CheckRow
                  label={partNames[part]}
                  detail={part === 'note' ? 'On days that have one' : undefined}
                  checked={at >= 0}
                  onChange={(on) => change(on ? [...shown, part] : shown.filter((other) => other !== part))}
                />
              </View>
              {at >= 0 && (
                <>
                  <IconButton
                    label={`Move ${partNames[part]} up`}
                    icon="arrow-up"
                    disabled={at === 0}
                    onPress={() => move(part, -1)}
                  />
                  <IconButton
                    label={`Move ${partNames[part]} down`}
                    icon="arrow-down"
                    disabled={at === shown.length - 1}
                    onPress={() => move(part, 1)}
                  />
                </>
              )}
            </View>
          );
        })}
      </View>
      <Rule />
      <LinkRow
        label="Nutrients"
        detail={nutrients.length === 0 ? 'Only calories and macros' : nutrients.join(', ')}
        onPress={() => openPage('/settings/on-today')}
      />
      {shown.includes('water') && (
        <>
          <Rule />
          <LinkRow label="Water" detail="Your goal, and how much a glass is" onPress={() => openPage('/water')} />
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
