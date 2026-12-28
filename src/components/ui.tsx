import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  type PressableProps,
  ScrollView,
  StyleSheet,
  Text,
  type TextProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { display, gutter, useTheme } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Body text in the phone's own typeface. `quiet` is for supporting details. */
export function Txt({
  kind = 'body',
  quiet = false,
  style,
  ...props
}: TextProps & { kind?: 'body' | 'small' | 'section'; quiet?: boolean }) {
  const theme = useTheme();
  return <Text {...props} style={[styles[kind], { color: quiet ? theme.quiet : theme.ink }, style]} />;
}

/** Numbers and titles, in the display typeface. */
export function Big({ size, style, ...props }: TextProps & { size: number }) {
  const theme = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={1.4}
      {...props}
      style={[styles.big, { fontSize: size, lineHeight: size * 1.2, color: theme.ink }, style]}
    />
  );
}

export function Rule() {
  return <View style={[styles.rule, { backgroundColor: useTheme().line }]} />;
}

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  icon?: IconName;
  /** Filled for the one main action on a screen, outlined for others, plain inside lists. */
  look?: 'filled' | 'outlined' | 'plain';
};

export function Button({ label, icon, look = 'filled', disabled, ...props }: ButtonProps) {
  const theme = useTheme();
  const colour = look === 'filled' ? theme.ground : theme.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label} // without this, screen readers try to read the icon too
      disabled={disabled}
      {...props}
      style={({ pressed }) => [
        styles.button,
        look === 'filled' && { backgroundColor: theme.ink },
        look === 'outlined' && { borderWidth: 1.5, borderColor: theme.ink },
        look === 'plain' && styles.plainButton,
        { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
      ]}>
      {icon && <Ionicons name={icon} size={20} color={colour} />}
      <Text style={[look === 'plain' ? styles.plainLabel : styles.buttonLabel, { color: colour }]}>{label}</Text>
    </Pressable>
  );
}

type IconButtonProps = Omit<PressableProps, 'children' | 'style'> & { label: string; icon: IconName };

export function IconButton({ label, icon, ...props }: IconButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...props}
      style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.5 : 1 }]}>
      <Ionicons name={icon} size={24} color={theme.ink} />
    </Pressable>
  );
}

/** One choice out of a few, such as the meal a food goes in. */
export function Choice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={styles.choices}>
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            aria-checked={chosen}
            onPress={() => onChange(option.value)}
            style={[
              styles.choice,
              { borderColor: chosen ? theme.ink : theme.line, backgroundColor: chosen ? theme.ink : 'transparent' },
            ]}>
            <Text style={[styles.choiceLabel, { color: chosen ? theme.ground : theme.ink }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A page's top line: back button if there's somewhere to go back to, title, then its actions. */
export function Header({ title, back = false, children }: { title: string; back?: boolean; children?: ReactNode }) {
  return (
    <View style={styles.header}>
      {back && (
        <View style={styles.back}>
          <IconButton
            label="Back"
            icon="chevron-back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
        </View>
      )}
      <Big size={26} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
        {title}
      </Big>
      {children}
    </View>
  );
}

/** Every screen: safe edges, a header that stays put, and content that moves clear of the keyboard. */
export function Page({
  header,
  children,
  scroll = true,
}: {
  header: ReactNode;
  children: ReactNode;
  scroll?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.page, { backgroundColor: theme.ground }]}>
      <View style={[styles.column, { paddingTop: insets.top + 8 }]}>
        <View style={styles.sides}>{header}</View>
        {scroll ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={[styles.sides, { paddingBottom: insets.bottom + 32 }]}>
            {children}
          </ScrollView>
        ) : (
          children
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 14, lineHeight: 19 },
  section: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  big: { fontFamily: display, includeFontPadding: false },
  rule: { height: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  button: {
    minHeight: 52,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonLabel: { fontSize: 17, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  plainButton: { minHeight: 44, paddingHorizontal: 0, paddingVertical: 8, alignSelf: 'flex-start' },
  plainLabel: { fontSize: 16, fontWeight: '600' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5, justifyContent: 'center' },
  choiceLabel: { fontSize: 15, fontWeight: '600' },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center' },
  back: { marginLeft: -12 },
  title: { flex: 1 },
  page: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  sides: { paddingHorizontal: gutter },
});
