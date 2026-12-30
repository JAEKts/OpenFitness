import { Platform } from 'react-native';

/**
 * What a screen reader says for a box to type in. Android's reads out what's in the box and leaves out its
 * label, so "250" could be anything. A hint is read after it: "250, edit box, set 1 weight in lb". A number
 * that only shows faintly is read like one you typed, so the hint says that it isn't.
 */
export function spoken(label: string, text: string, faint: string) {
  if (Platform.OS !== 'android' || (text === '' && faint === '')) return { accessibilityLabel: label };
  return { accessibilityLabel: label, accessibilityHint: text === '' ? `${label}, still empty` : `${label}.` };
}
