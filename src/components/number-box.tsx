import { type Ref, useImperativeHandle, useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputInstance, type TextStyle } from 'react-native';

import { editNumber, readClock, readNumber, showClock } from '@/lib/numbers';
import { display, useTheme } from '@/theme';

type Props = {
  value: number | null;
  /** Shown faintly while the box is empty, such as last time's number. */
  hint?: number | null;
  /** Called as you type, whenever the text is a complete number, so nothing is lost if you leave. */
  onChange: (value: number | null) => void;
  /** Called when you leave the box with nothing in it. */
  onLeftEmpty?: () => void;
  /** Said by screen readers. The box itself has no visible label. */
  label: string;
  kind?: 'decimal' | 'whole' | 'clock';
  size?: number;
  /** Drops the box once a set is done, leaving just the number. */
  settled?: boolean;
  autoFocus?: boolean;
  /** For a row of boxes: the keyboard's button then goes on to the next one, and this moves it there. */
  onNext?: () => void;
  ref?: Ref<TextInputInstance>;
  style?: TextStyle;
};

export function NumberBox({
  value,
  hint,
  onChange,
  onLeftEmpty,
  label,
  kind = 'decimal',
  size = 22,
  settled = false,
  autoFocus,
  onNext,
  ref,
  style,
}: Props) {
  const theme = useTheme();
  // What's being typed, which can be ahead of the value: "62." on the way to 62.5.
  const [draft, setDraft] = useState<string | null>(null);
  const clock = kind === 'clock';
  const show = (number: number | null | undefined) =>
    clock ? (number == null ? '' : showClock(number)) : editNumber(number);
  const saved = show(value);
  const box = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => box.current!);

  function start() {
    setDraft(saved);
    // On an iPhone, selectTextOnFocus can come after the first digit, and then the second one replaces
    // it. This does the same, but not once you've started typing.
    if (Platform.OS === 'ios') box.current?.setSelection(0, saved.length);
  }

  function type(text: string) {
    if (clock) {
      const seconds = readClock(text);
      setDraft(seconds === null ? '' : showClock(seconds));
      onChange(seconds);
      return;
    }
    const clean = kind === 'whole' ? text.replace(/\D/g, '') : text;
    setDraft(clean);
    const number = readNumber(clean);
    if (number !== undefined) onChange(number);
  }

  return (
    <TextInput
      ref={box}
      accessibilityLabel={label}
      value={draft ?? saved}
      placeholder={show(hint)}
      placeholderTextColor={theme.steel}
      onChangeText={type}
      onFocus={start}
      onBlur={() => {
        if (draft?.trim() === '') onLeftEmpty?.();
        setDraft(null);
      }}
      onSubmitEditing={onNext}
      returnKeyType={onNext ? 'next' : 'done'} // an iPhone's number keys only get this button if it has a name
      submitBehavior={onNext && 'submit'} // keeps the keyboard up
      selectTextOnFocus={Platform.OS !== 'ios'}
      autoFocus={autoFocus}
      keyboardType={kind === 'decimal' ? 'decimal-pad' : 'number-pad'}
      maxLength={9}
      maxFontSizeMultiplier={1.3}
      style={[
        styles.box,
        { fontSize: size, color: theme.ink, backgroundColor: theme.field, borderColor: theme.line },
        settled && styles.settled,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  box: {
    fontFamily: display,
    minHeight: 48,
    minWidth: 0,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false, // Android's extra space would push the number off centre
  },
  settled: { backgroundColor: 'transparent', borderColor: 'transparent' },
});
