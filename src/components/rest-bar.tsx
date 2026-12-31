import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Big, Txt } from '@/components/ui';
import { showClock } from '@/lib/numbers';
import { addRest, setRestBarHeight, stopRest, useRest } from '@/state/rest';
import { useRoomBelow } from '@/state/typing';
import { gutter, useTheme, useZoom } from '@/theme';

/** The rest that's running, at the bottom of the workout. The line on top gets shorter as it passes. */
export function RestBar() {
  const theme = useTheme();
  const room = useRoomBelow();
  const rest = useRest();
  // On a narrow phone or with large letters, what comes next gets a line of its own, or it would be cut off.
  const isTall = useWindowDimensions().width / useZoom() < 350;
  if (!rest) return null;
  const { left, startedAt, endsAt, title, text } = rest;
  const isOver = left === 0;
  const share = Math.min(1, (left * 1000) / (endsAt - startedAt));

  const next = (
    <View style={!isTall && styles.next}>
      <Txt kind="small" numberOfLines={2} style={styles.set}>
        {title}
      </Txt>
      <Txt kind="small" quiet numberOfLines={2}>
        {text}
      </Txt>
    </View>
  );
  return (
    <View
      onLayout={({ nativeEvent }) => setRestBarHeight(nativeEvent.layout.height - room)}
      style={[styles.bar, { backgroundColor: theme.field, borderColor: theme.line, paddingBottom: room + 10 }]}>
      <View style={[styles.line, { width: `${share * 100}%`, backgroundColor: theme.ink }]} />
      {isTall && next}
      <View style={styles.row}>
        <Big size={isOver ? 20 : 34} accessibilityLiveRegion={isOver ? 'polite' : 'none'} style={styles.time}>
          {isOver ? 'Rest over' : showClock(left)}
        </Big>
        {isTall ? <View style={styles.next} /> : next}
        {!isOver && (
          <>
            <Action label="+30 s" spoken="Rest 30 seconds longer" onPress={() => addRest(30)} />
            <Action label="Skip" spoken="Skip the rest" onPress={stopRest} />
          </>
        )}
      </View>
    </View>
  );
}

function Action({ label, spoken, onPress }: { label: string; spoken: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Txt style={styles.actionLabel}>{label}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { paddingTop: 12, paddingHorizontal: gutter, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  line: { position: 'absolute', top: 0, left: 0, height: 4 },
  time: { fontVariant: ['tabular-nums'] },
  next: { flex: 1 },
  set: { fontWeight: '600' },
  action: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontWeight: '700' },
  pressed: { opacity: 0.6 },
});
