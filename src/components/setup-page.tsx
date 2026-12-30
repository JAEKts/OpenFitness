import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Header, Page, Txt } from '@/components/ui';
import { gutter, useTheme } from '@/theme';

const steps = [1, 2, 3, 4];

type Props = {
  step: number;
  title: string;
  back?: boolean;
  children: ReactNode;
  /** The button that goes on. Without one, the page has its own. */
  next?: {
    label?: string;
    disabled: boolean;
    /** What still has to be filled in: "age and height". */
    missing?: string;
    onPress: () => void;
  };
  /** Ways around the setup, under the button. */
  others?: ReactNode;
};

/** One page of the setup. The bar at the top gets another plate with each step. */
export function SetupPage({ step, title, back = true, children, next, others }: Props) {
  const theme = useTheme();
  return (
    <Page
      header={
        <>
          <Header back={back} title={title} />
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={`Step ${step} of ${steps.length}`}
            style={styles.bar}>
            <View style={[styles.shaft, { backgroundColor: theme.steel }]} />
            <View style={[styles.sleeve, { backgroundColor: theme.steel }]} />
            <View style={[styles.collar, { backgroundColor: theme.steel }]} />
            {steps.map((number) => (
              <View key={number} style={[styles.plate, number <= step && { backgroundColor: theme.ink }]} />
            ))}
          </View>
        </>
      }>
      <View style={styles.content}>
        {children}
        {next && <Button label={next.label ?? 'Next'} disabled={next.disabled} onPress={next.onPress} />}
        {next?.disabled && next.missing && <Txt quiet>Still to fill in: {next.missing}.</Txt>}
        {others}
      </View>
    </Page>
  );
}

/** A question with a box to fill in beside it. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Txt kind="section" style={styles.label}>
        {label}
      </Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 34, marginBottom: 6 },
  shaft: { position: 'absolute', left: -gutter, width: gutter + 4, height: 5 },
  sleeve: { position: 'absolute', left: 4, right: 0, height: 9, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  collar: { width: 7, height: 18, borderRadius: 2 },
  plate: { flex: 1, height: 26, borderRadius: 4 },
  content: { gap: 18, paddingTop: 8 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  label: { flexGrow: 1, flexShrink: 1 },
});
