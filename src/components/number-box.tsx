import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';

import { editNumber, placeDigits, readClock, readNumber, showClock } from '@/lib/numbers';
import { spoken } from '@/lib/spoken';
import { corner, display, useTheme } from '@/theme';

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
  /** Its place on the page, such as how wide it is. */
  style?: ViewStyle;
};

/** The letters grow with the phone's text size up to here. They start out big. */
const mostZoom = 1.3;
/** How wide the text gets for each point of its size. In this font, all digits are the same. */
const widthOf = (text: string) => [...text].reduce((sum, letter) => sum + (/\d/.test(letter) ? 0.667 : 0.333), 0);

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

  // Android leaves the cursor in the box when the keyboard goes away, and a swipe that starts there would bring it
  // back up. The wait is for a new page, whose first box gets the cursor while the last page's keyboard is leaving.
  const isTyping = draft !== null;
  useEffect(() => {
    if (!isTyping || Platform.OS !== 'android') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listener = Keyboard.addListener('keyboardDidHide', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!Keyboard.isVisible()) box.current?.blur();
      }, 1000);
    });
    return () => {
      listener.remove();
      clearTimeout(timer);
    };
  }, [isTyping]);

  function start() {
    setDraft(saved);
    // On an iPhone, selectTextOnFocus can come after the first digit, and then the second one replaces
    // it. This does the same, but not once you've started typing.
    if (Platform.OS === 'ios') box.current?.setSelection(0, saved.length);
  }

  function type(text: string) {
    if (clock) {
      setDraft(placeDigits(text));
      onChange(readClock(text));
      return;
    }
    const clean = kind === 'whole' ? text.replace(/\D/g, '') : text;
    setDraft(clean);
    const number = readNumber(clean);
    if (number !== undefined) onChange(number);
  }

  const text = draft ?? saved;
  const faint = text === '' ? show(hint) : '';
  // Not by growing into what's around it: on a phone, that can be as high as the whole line it's on.
  const { minHeight = styles.box.minHeight } = StyleSheet.flatten(style) ?? {};

  // On a narrow phone or with large text, a number such as 102.5 gets smaller instead of running out of its box.
  const [room, setRoom] = useState<number | null>(null);
  const zoom = Math.min(useWindowDimensions().fontScale, mostZoom);
  const fits = room === null ? size : room / (Math.max(widthOf(text || faint), 0.667) * zoom);
  const input = (
    <TextInput
      disableFullscreenUI // on its side, a phone would show only this box and the keyboard
      ref={box}
      {...spoken(label, text, faint)}
      value={text}
      placeholder={faint}
      placeholderTextColor={theme.quiet}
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
      maxFontSizeMultiplier={mostZoom}
      onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.width - 2 * styles.box.paddingHorizontal - 4)}
      style={[
        styles.box,
        {
          minHeight,
          fontSize: Math.max(11, Math.min(size, fits)),
          color: theme.ink,
          backgroundColor: theme.field,
          borderColor: theme.edge,
        },
        settled && styles.settled,
      ]}
    />
  );
  if (Platform.OS !== 'android') return <View style={style}>{input}</View>;
  // On Android, a box with its text in the middle keeps every swipe that starts on it to itself, and the page stays
  // where it is. So until someone types in it, what's around it takes the touches.
  return (
    <Pressable
      accessible={false}
      focusable={false}
      pointerEvents={isTyping ? 'box-none' : 'box-only'}
      onPress={() => box.current?.focus()}
      style={style}>
      {input}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    fontFamily: display,
    minHeight: 48,
    minWidth: 0,
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: corner.box,
    borderWidth: 1,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false, // Android's extra space would push the number off centre
  },
  settled: { backgroundColor: 'transparent', borderColor: 'transparent' },
});
