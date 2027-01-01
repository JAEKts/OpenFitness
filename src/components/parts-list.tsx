import { StyleSheet, View } from 'react-native';

import { Rows } from '@/components/card';
import { CheckRow, IconButton } from '@/components/ui';

type Props<T extends string> = {
  names: Record<T, string>;
  /** The ones that show, in order, and then the others. */
  listed: T[];
  shown: T[];
  detail?: Partial<Record<T, string>>;
  onChange: (shown: T[]) => void;
};

/** The parts of a page, to tick and to put in order. */
export function PartsList<T extends string>({ names, listed, shown, detail, onChange }: Props<T>) {
  function move(part: T, by: 1 | -1) {
    const at = shown.indexOf(part);
    const next = [...shown];
    [next[at], next[at + by]] = [next[at + by]!, next[at]!];
    onChange(next);
  }

  return (
    <Rows>
      {listed.map((part) => {
        const at = shown.indexOf(part);
        return (
          <View key={part} style={styles.row}>
            <View style={styles.grow}>
              <CheckRow
                label={names[part]}
                detail={detail?.[part]}
                checked={at >= 0}
                onChange={(on) => onChange(on ? [...shown, part] : shown.filter((other) => other !== part))}
              />
            </View>
            {at >= 0 && (
              <>
                <IconButton
                  label={`Move ${names[part]} up`}
                  icon="arrow-up"
                  disabled={at === 0}
                  onPress={() => move(part, -1)}
                />
                <IconButton
                  label={`Move ${names[part]} down`}
                  icon="arrow-down"
                  disabled={at === shown.length - 1}
                  onPress={() => move(part, 1)}
                />
              </>
            )}
          </View>
        );
      })}
    </Rows>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginRight: -12, minHeight: 56 },
  grow: { flex: 1 },
});
