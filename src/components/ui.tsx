import Ionicons from '@expo/vector-icons/Ionicons';
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type Ref,
  type RefObject,
  useContext,
  useEffect,
  useRef,
} from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  type PressableProps,
  ScrollView,
  type ScrollViewInstance,
  type ScrollViewProps,
  StyleSheet,
  Text,
  TextInput,
  type TextInstance,
  type TextProps,
  View,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBack } from '@/lib/go-back';
import { useReaderStart } from '@/lib/screen-reader';
import { display, gutter, mostBigZoom, useTheme } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * A picture beside words that say the same, or in a button with a name. Screen readers skip it unless it has a label:
 * to the phone it's a letter, and they'd try to read that.
 */
export function Icon(props: ComponentProps<typeof Ionicons>) {
  return <Ionicons aria-hidden={props.accessibilityLabel === undefined} {...props} />;
}

/** Body text in the phone's own typeface. `quiet` is for supporting details. */
export function Txt({
  kind = 'body',
  quiet = false,
  heading = false,
  style,
  ...props
}: TextProps & {
  kind?: 'body' | 'small' | 'section';
  quiet?: boolean;
  /** Names a part of the page. Screen readers can jump from one to the next. */
  heading?: boolean;
}) {
  const theme = useTheme();
  return (
    <Text
      accessibilityRole={heading ? 'header' : undefined}
      {...props}
      style={[styles[kind], { color: quiet ? theme.quiet : theme.ink }, style]}
    />
  );
}

/** Numbers and titles, in the display typeface. */
export function Big({ size, style, ...props }: TextProps & { size: number; ref?: Ref<TextInstance> }) {
  const theme = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={mostBigZoom}
      {...props}
      style={[styles.big, { fontSize: size, lineHeight: size * 1.2, color: theme.ink }, style]}
    />
  );
}

/**
 * A spot where a line can turn up by itself, such as what went wrong. Screen readers then say it.
 * Android only notices what changes inside something that's already there, so this stays when it's empty.
 */
export function Notices({ children }: { children: ReactNode }) {
  const isEmpty = !children || (Array.isArray(children) && children.length === 0);
  return (
    <View accessibilityLiveRegion="polite" collapsable={false} style={isEmpty ? styles.noNotices : styles.notices}>
      {children}
    </View>
  );
}

export function Rule() {
  return <View style={[styles.rule, { backgroundColor: useTheme().line }]} />;
}

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  icon?: IconName;
  /** Filled for the one main action on a screen, outlined for others, plain inside lists. */
  /** The small one is for in a header. */
  look?: 'filled' | 'outlined' | 'plain' | 'small';
};

export function Button({ label, icon, look = 'filled', disabled, ...props }: ButtonProps) {
  const theme = useTheme();
  const isFilled = look === 'filled' || look === 'small';
  const colour = isFilled ? theme.ground : theme.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label} // without this, screen readers try to read the icon too
      disabled={disabled}
      {...props}
      style={({ pressed }) => [
        styles.button,
        isFilled && { backgroundColor: theme.ink },
        look === 'small' && styles.smallButton,
        look === 'outlined' && { borderWidth: 1.5, borderColor: theme.ink },
        look === 'plain' && styles.plainButton,
        { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
      ]}>
      {icon && <Icon name={icon} size={20} color={colour} />}
      <Text
        style={[
          look === 'plain' ? styles.plainLabel : styles.buttonLabel,
          look === 'small' && styles.smallLabel,
          icon && styles.besideIcon,
          look === 'plain' && !icon && styles.underlined, // or it would look like any other bold words
          { color: colour },
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

type IconButtonProps = Omit<PressableProps, 'children' | 'style'> & { label: string; icon: IconName; color?: string };

export function IconButton({ label, icon, color, disabled, ...props }: IconButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      {...props}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled ? 0.3 : pressed ? 0.5 : 1 }]}>
      <Icon name={icon} size={24} color={color ?? theme.ink} />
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
              { borderColor: chosen ? theme.ink : theme.edge, backgroundColor: chosen ? theme.ink : 'transparent' },
            ]}>
            <Text style={[styles.choiceLabel, { color: chosen ? theme.ground : theme.ink }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Switches between the parts of one page, such as a workout page's history and exercises. */
export function Segments<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  const row = useRef<ScrollViewInstance>(null);
  const tabs = useRef(new Map<T, { x: number; width: number }>());
  const seen = useRef({ x: 0, width: 0 });
  /** Scrolls just far enough to show all of a tab, and a bit of the one next to it. */
  const showTab = (tab: T, animated: boolean) => {
    const place = tabs.current.get(tab);
    const { x, width } = seen.current;
    if (!place || width === 0) return;
    const end = place.x + place.width;
    if (place.x < x) row.current?.scrollTo({ x: Math.max(0, place.x - 40), animated });
    else if (end > x + width) row.current?.scrollTo({ x: end - width + 40, animated });
  };
  return (
    // It scrolls sideways when large letters or a narrow phone leave too little room.
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityRole="tablist"
      scrollEventThrottle={16}
      onScroll={({ nativeEvent }) => {
        seen.current.x = nativeEvent.contentOffset.x;
      }}
      onLayout={({ nativeEvent }) => {
        seen.current.width = nativeEvent.layout.width;
        showTab(value, false);
      }}
      style={[styles.segments, { borderColor: theme.line }]}
      contentContainerStyle={styles.segmentRow}>
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            aria-selected={chosen}
            onLayout={({ nativeEvent }) => {
              tabs.current.set(option.value, nativeEvent.layout);
              if (chosen) showTab(option.value, false);
            }}
            onPress={() => {
              onChange(option.value);
              showTab(option.value, true);
            }}
            style={[styles.segment, { borderColor: chosen ? theme.ink : 'transparent' }]}>
            <Text
              maxFontSizeMultiplier={1.4}
              style={[styles.segmentLabel, { color: chosen ? theme.ink : theme.quiet }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A line that opens another page, with what it's set to now. */
export function LinkRow({
  label,
  detail,
  value,
  icon,
  leaves = false,
  onPress,
}: {
  label: string;
  detail?: string;
  /** On the right, such as how many there are. */
  value?: string;
  icon?: IconName;
  /** It opens something outside the app. */
  leaves?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole={leaves ? 'link' : 'button'}
      accessibilityLabel={[label, value, detail].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}>
      {icon && <Icon name={icon} size={24} color={theme.ink} />}
      <View style={styles.title}>
        <Txt kind="section">{label}</Txt>
        {detail !== undefined && <Txt quiet>{detail}</Txt>}
      </View>
      {value !== undefined && <Txt quiet>{value}</Txt>}
      <Icon name={leaves ? 'open-outline' : 'chevron-forward'} size={22} color={theme.quiet} />
    </Pressable>
  );
}

/** A line you can tick, on its own or in a list. With `oneOf`, only one line in the list can be. */
export function CheckRow({
  label,
  detail,
  spoken = detail ? `${label}, ${detail}` : label,
  checked,
  oneOf = false,
  disabled = false,
  onChange,
}: {
  label: string;
  detail?: string;
  /** What screen readers call it, for when there are more with the same label. */
  spoken?: string;
  checked: boolean;
  oneOf?: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const theme = useTheme();
  const [on, off] = oneOf
    ? (['radio-button-on', 'radio-button-off'] as const)
    : (['checkbox', 'square-outline'] as const);
  return (
    <Pressable
      accessibilityRole={oneOf ? 'radio' : 'checkbox'}
      accessibilityLabel={spoken}
      aria-checked={checked}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => [styles.check, { opacity: disabled ? 0.5 : pressed ? 0.6 : 1 }]}>
      <Icon name={checked ? on : off} size={24} color={checked ? theme.ink : theme.quiet} />
      <View style={styles.title}>
        <Txt>{label}</Txt>
        {detail !== undefined && (
          <Txt kind="small" quiet>
            {detail}
          </Txt>
        )}
      </View>
    </Pressable>
  );
}

type HeaderProps = {
  title: string;
  back?: boolean;
  /** Makes the title a button, with `titleHint` saying what it does. */
  onTitle?: () => void;
  titleHint?: string;
  children?: ReactNode;
};

/** The view with all of a page in it. */
const PageContext = createContext<RefObject<ViewInstance | null>>({ current: null });

/** A page's top line: back button if there's somewhere to go back to, title, then its actions. */
export function Header({ title, back = false, onTitle, titleHint, children }: HeaderProps) {
  const theme = useTheme();
  const name = useRef<TextInstance>(null);
  const button = useRef<ViewInstance>(null);
  useReaderStart(useContext(PageContext), onTitle ? button : name, back);
  // A title that's a button leaves less room: "Wed, Dec 30, 2025" next to three more buttons, for one.
  const long = title.length > (onTitle ? 14 : 20);
  const words = (
    <Big
      ref={name}
      size={long ? 20 : 26}
      accessibilityRole={onTitle ? undefined : 'header'}
      numberOfLines={long ? 2 : 1}
      adjustsFontSizeToFit
      style={onTitle ? styles.shrink : styles.title}>
      {title}
    </Big>
  );
  return (
    <View style={styles.header}>
      {back && (
        <View style={styles.back}>
          <IconButton label="Back" icon="chevron-back" onPress={goBack} />
        </View>
      )}
      {onTitle ? (
        <Pressable
          ref={button}
          accessibilityRole="button"
          accessibilityLabel={title} // without this, screen readers try to read the icon too
          accessibilityHint={titleHint}
          onPress={onTitle}
          style={({ pressed }) => [styles.title, styles.titleButton, { opacity: pressed ? 0.6 : 1 }]}>
          {words}
          <Icon name="chevron-down" size={22} color={theme.ink} />
        </Pressable>
      ) : (
        words
      )}
      {children}
    </View>
  );
}

/**
 * A page gets shorter when the keyboard comes up, which can leave the box you just tapped out of sight.
 * Android then scrolls to it by itself. On an iPhone, this does.
 */
function useBoxInSight(list: RefObject<ScrollViewInstance | null>) {
  const seen = useRef({ top: 0, height: 0 });
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const listener = Keyboard.addListener('keyboardDidShow', () => {
      const box = TextInput.State.currentlyFocusedInput();
      const content = list.current?.getInnerViewRef();
      if (!box || !content) return;
      box.measureLayout(
        content,
        (_left, top, _width, height) => {
          const bottom = top + height + 16;
          if (bottom > seen.current.top + seen.current.height) {
            list.current?.scrollTo({ y: bottom - seen.current.height });
          }
        },
        () => {}, // it's on another page
      );
    });
    return () => listener.remove();
  }, [list]);

  const onLayout: ScrollViewProps['onLayout'] = ({ nativeEvent }) => {
    seen.current.height = nativeEvent.layout.height;
  };
  const onScroll: ScrollViewProps['onScroll'] = ({ nativeEvent }) => {
    seen.current.top = nativeEvent.contentOffset.y;
  };
  return Platform.OS === 'ios' ? { onLayout, onScroll, scrollEventThrottle: 16 } : undefined;
}

const ShowContext = createContext<(view: ViewInstance) => void>(() => {});
/** Scrolls the page to something on it, unless all of it is in sight already. */
export const useShow = () => useContext(ShowContext);

function showOn(list: ScrollViewInstance | null, view: ViewInstance) {
  const content = list?.getInnerViewRef();
  if (!list || !content) return;
  list.measureInWindow((_left, top, _width, height) =>
    view.measureInWindow((_itsLeft, itsTop, _itsWidth, itsHeight) => {
      if (itsTop >= top && itsTop + itsHeight <= top + height) return;
      view.measureLayout(
        content,
        (_x, y) => list.scrollTo({ y: Math.max(0, y - height / 3) }),
        () => {}, // it's gone
      );
    }),
  );
}

/** Every screen: safe edges, a header that stays put, and content that moves clear of the keyboard. */
export function Page({
  header,
  children,
  footer,
  scroll = true,
}: {
  header: ReactNode;
  children: ReactNode;
  /** Stays at the bottom, above the keyboard. */
  footer?: ReactNode;
  scroll?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const list = useRef<ScrollViewInstance>(null);
  const boxInSight = useBoxInSight(list);
  const page = useRef<ViewInstance>(null);
  return (
    <KeyboardAvoidingView
      behavior="padding"
      // An iPhone's keyboard covers the line at the bottom of the screen, so the room kept free for that can go.
      keyboardVerticalOffset={Platform.OS === 'ios' ? -insets.bottom : 0}
      style={[styles.page, { backgroundColor: theme.ground }]}>
      <View ref={page} collapsable={false} style={[styles.column, { paddingTop: insets.top + 8 }]}>
        <View style={styles.sides}>
          <PageContext value={page}>{header}</PageContext>
        </View>
        {scroll ? (
          <ScrollView
            ref={list}
            {...boxInSight}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={[styles.sides, { paddingBottom: insets.bottom + 32 }]}>
            <ShowContext value={(view) => showOn(list.current, view)}>{children}</ShowContext>
          </ScrollView>
        ) : (
          children
        )}
        {footer}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 14, lineHeight: 19 },
  section: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  big: { fontFamily: display, includeFontPadding: false },
  notices: { gap: 10 },
  // Takes no room, not even the gap between two lines.
  noNotices: { position: 'absolute' },
  rule: { height: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  button: {
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonLabel: { fontSize: 17, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  // Two lines in the middle would leave the icon on its own, far to the left.
  besideIcon: { textAlign: 'left' },
  // Android asks for 48 by 48 at least, for everything you tap.
  plainButton: { minHeight: 48, minWidth: 48, paddingHorizontal: 0, paddingVertical: 8, alignSelf: 'flex-start' },
  plainLabel: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  smallButton: { minHeight: 48, minWidth: 48, paddingVertical: 8 },
  smallLabel: { fontSize: 16 },
  underlined: { textDecorationLine: 'underline' },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceLabel: { fontSize: 15, fontWeight: '600' },
  segments: { flexGrow: 0, borderBottomWidth: StyleSheet.hairlineWidth },
  segmentRow: { gap: 18 },
  segment: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3 },
  segmentLabel: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 14 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 6 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center' },
  back: { marginLeft: -12 },
  title: { flex: 1 },
  titleButton: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48 },
  shrink: { flexShrink: 1 },
  page: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  sides: { paddingHorizontal: gutter },
});
