import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { type IconName, Txt } from '@/components/ui';
import { removeEntry, restoreEntry } from '@/db/diary';
import { openPage } from '@/lib/open-page';
import { foodsText } from '@/lib/portions';
import { useSave } from '@/state/database';
import { say } from '@/state/toast';
import { gutter, useTheme } from '@/theme';

let height = 0;
const watchers = new Set<() => void>();
function setHeight(next: number) {
  if (next === height) return;
  height = next;
  watchers.forEach((watcher) => watcher());
}
function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}
/** The room it takes at the bottom of Today, or 0 while nothing is picked. */
export const usePickedBarHeight = () => useSyncExternalStore(watch, () => height);

/** What can be done with the foods that are picked on Today. */
export function PickedBar({ picked, onDone }: { picked: string[]; onDone: () => void }) {
  const theme = useTheme();
  const save = useSave();
  const ids = picked.join(',');
  useEffect(() => () => setHeight(0), []);

  function go(open: () => void) {
    onDone();
    open();
  }
  function remove() {
    save(({ db }) => picked.forEach((id) => removeEntry(db, id)));
    say(`Removed ${foodsText(picked.length)}`, () => save(({ db }) => picked.forEach((id) => restoreEntry(db, id))));
    onDone();
  }

  return (
    <View
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      style={[styles.bar, { backgroundColor: theme.field, borderColor: theme.line }]}>
      <Action
        icon="copy-outline"
        label="Copy"
        spoken="Copy to another day or meal"
        onPress={() => go(() => openPage({ pathname: '/copy-foods', params: { ids } }))}
      />
      <Action
        icon="arrow-forward"
        label="Move"
        spoken="Move to another day or meal"
        onPress={() => go(() => openPage({ pathname: '/copy-foods', params: { ids, move: 'yes' } }))}
      />
      <Action
        icon="bookmark-outline"
        label="Save"
        spoken="Save them, to log them together"
        onPress={() => go(() => openPage({ pathname: '/name', params: { of: 'together', id: ids } }))}
      />
      <Action icon="trash-outline" label="Remove" spoken="Remove from diary" onPress={remove} />
    </View>
  );
}

type ActionProps = { icon: IconName; label: string; spoken: string; onPress: () => void };

function Action({ icon, label, spoken, onPress }: ActionProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Ionicons name={icon} size={24} color={theme.ink} />
      <Txt kind="small" numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.label}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, paddingHorizontal: gutter - 12 },
  action: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8 },
  label: { fontWeight: '600' },
  pressed: { opacity: 0.6 },
});
