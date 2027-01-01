import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Barbell } from '@/components/barbell';
import { Button, Header, Page, Txt } from '@/components/ui';
import { between, useIsLow, useTheme } from '@/theme';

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

/** One page of the setup. With every step, another plate fills up on each end of the bar at the top. */
export function SetupPage({ step, title, back = true, children, next, others }: Props) {
  const theme = useTheme();
  const isLow = useIsLow();
  return (
    <Page
      header={
        <>
          <Header back={back} title={title} />
          {/* The last page has a barbell of its own. */}
          {step < steps.length && (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`Step ${step} of ${steps.length}`}
              style={styles.bar}>
              <Barbell
                plates={steps.map((number) => ({
                  key: String(number),
                  colour: theme.ink,
                  filled: number <= step ? 1 : 0,
                }))}
                width={isLow ? 96 : 168}
              />
            </View>
          )}
        </>
      }>
      <View style={styles.content}>
        {children}
        {next && (
          <View style={styles.next}>
            <Button label={next.label ?? 'Next'} disabled={next.disabled} onPress={next.onPress} />
          </View>
        )}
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
      <Txt style={styles.label}>{label}</Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingBottom: 8 },
  content: { gap: between },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingVertical: 4 },
  label: { flexGrow: 1, flexShrink: 1 },
  next: { paddingTop: 8 },
});
