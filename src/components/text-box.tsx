import type { Ref } from 'react';
import { StyleSheet, TextInput, type TextInputInstance, type TextInputProps } from 'react-native';

import { spoken } from '@/lib/spoken';
import { corner, useTheme } from '@/theme';

type Props = Omit<TextInputProps, 'onChange' | 'onChangeText' | 'accessibilityLabel'> & {
  /** Said by screen readers. The box itself has no visible label. */
  label: string;
  onChange: (text: string) => void;
  /** For a row of boxes: the keyboard's button then goes on to the next one, and this moves it there. */
  onNext?: () => void;
  ref?: Ref<TextInputInstance>;
};

export function TextBox({ label, onChange, onNext, style, ...props }: Props) {
  const theme = useTheme();
  return (
    <TextInput
      disableFullscreenUI // on its side, a phone would show only this box and the keyboard
      {...spoken(label, props.value ?? '', props.placeholder ?? '')}
      onChangeText={onChange}
      placeholderTextColor={theme.quiet}
      returnKeyType={onNext ? 'next' : 'done'}
      submitBehavior={onNext && 'submit'} // keeps the keyboard up
      onSubmitEditing={onNext}
      {...props}
      style={[styles.box, { color: theme.ink, backgroundColor: theme.field, borderColor: theme.edge }, style]}
    />
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: 52,
    minWidth: 0,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
    borderWidth: 1,
    borderRadius: corner.box,
  },
});
