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
  useState,
} from 'react';
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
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

import { Tap, TapShape, wide } from '@/components/tap';
import { goBack } from '@/lib/go-back';
import { useLessMotion } from '@/lib/less-motion';
import { mix } from '@/lib/palette';
import { useReaderStart } from '@/lib/screen-reader';
import { useIsTyping } from '@/state/typing';
import { between, corner, display, gutter, isLarge, mostBigZoom, useIsLow, useTheme, useZoom, widest } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * A picture beside words that say the same, or in a button with a name. Screen readers skip it unless it has a label:
 * to the phone it's a letter, and they'd try to read that.
 */
export function Icon(props: ComponentProps<typeof Ionicons>) {
  return <Ionicons aria-hidden={props.accessibilityLabel === undefined} {...props} />;
}

/**
 * Text in the phone's own typeface. `small` and `quiet` are for supporting details, and `strong` is for the name of a
 * thing, such as a template in a list.
 */
export function Txt({
  kind = 'body',
  quiet = false,
  style,
  ...props
}: TextProps & { kind?: 'body' | 'small' | 'strong'; quiet?: boolean }) {
  const theme = useTheme();
  return <Text {...props} style={[styles[kind], { color: quiet ? theme.quiet : theme.ink }, style]} />;
}

/** How big the display typeface gets: in a heading or a line, in a title, and for the number a page is about. */
export const big = { line: 18, title: 24, number: 36, today: 52 };

/** Numbers and titles, in the display typeface. */
export function Big({ size, style, ...props }: TextProps & { size: number; ref?: Ref<TextInstance> }) {
  const theme = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={mostBigZoom}
      {...props}
      style={[styles.big, { fontSize: size, lineHeight: Math.round(size * 1.25), color: theme.ink }, style]}
    />
  );
}

/** Names a part of the page. Screen readers can jump from one to the next. */
export function Heading({
  children,
  action,
  inside = false,
}: {
  children: string;
  /** A small button for this part, at the end of the line. */
  action?: ReactNode;
  /** In the block that it names, and not above it. */
  inside?: boolean;
}) {
  return (
    <View style={[styles.heading, inside && styles.headingInside]}>
      <Big size={big.line} accessibilityRole="header" style={styles.title}>
        {children}
      </Big>
      {action}
    </View>
  );
}

/** Names a group of lines in a list, such as a letter. */
export function SmallHeading({ style, ...props }: TextProps) {
  return <Txt kind="small" accessibilityRole="header" {...props} style={[styles.smallHeading, style]} />;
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

/** Between two lines on a block. It starts where the words do, and runs to the edge. */
export function Rule() {
  return <View style={[styles.rule, { backgroundColor: useTheme().line }]} />;
}

/** A ripple that shows on a black button as well as on a white one. */
export const onInk = 'rgba(128, 128, 128, 0.4)';

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  icon?: IconName;
  /**
   * Filled for the one main action on a page, and tonal for the others. Small is for the main action in a header.
   * Plain is for in between other things: with an icon it has no shape, and without one it's a small tonal button.
   */
  look?: 'filled' | 'tonal' | 'small' | 'plain';
};

export function Button({ label, icon, look = 'filled', ...props }: ButtonProps) {
  const theme = useTheme();
  const isFilled = look === 'filled' || look === 'small';
  const isBare = look === 'plain' && icon !== undefined;
  const isSmall = look === 'small' || look === 'plain';
  const isOff = props.disabled === true;
  // One that can't be tapped yet is faint, but you can still read what it will do.
  const off = { ground: mix(theme.ground, theme.ink, 0.1), ink: mix(theme.ground, theme.ink, 0.5) };
  const colour = isOff ? off.ink : isFilled ? theme.ground : theme.ink;
  const ground = isOff ? off.ground : isFilled ? theme.ink : theme.tone;
  return (
    <TapShape
      accessibilityRole="button"
      accessibilityLabel={label} // without this, screen readers try to read the icon too
      {...props}
      // Android asks for 48 by 48 at least, for everything you tap.
      slop={isSmall && !isBare ? 4 : undefined}
      ripple={isFilled ? onInk : undefined}
      shape={[
        styles.button,
        isSmall && styles.smallButton,
        look === 'small' && styles.inHeader,
        isBare
          ? styles.bareButton
          : { backgroundColor: ground, borderColor: isFilled && !isOff ? theme.ink : theme.cardEdge },
      ]}
      fades={false}
      style={[styles.press, isSmall && styles.smallPress, isBare && styles.barePress]}>
      {icon && <Icon name={icon} size={20} color={colour} />}
      <Text style={[styles.buttonLabel, icon && styles.besideIcon, { color: colour }]}>{label}</Text>
    </TapShape>
  );
}

type IconButtonProps = Omit<PressableProps, 'children' | 'style'> & { label: string; icon: IconName; color?: string };

export function IconButton({ label, icon, color, ...props }: IconButtonProps) {
  const theme = useTheme();
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} circle={22} {...props} style={styles.iconButton}>
      <Icon name={icon} size={24} color={color ?? theme.ink} />
    </Tap>
  );
}

/** Something to pick or to filter by. Once it's on, it has a tick and a gray ground. */
export function Chip({
  label,
  on,
  icon,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & { label: string; on: boolean; icon?: IconName }) {
  const theme = useTheme();
  return (
    <TapShape
      {...props}
      slop={4}
      shape={[
        styles.chip,
        on ? { borderColor: theme.cardEdge, backgroundColor: theme.tone } : { borderColor: theme.edge },
      ]}
      style={styles.chipPress}>
      {on && <Icon name="checkmark" size={18} color={theme.ink} />}
      <Text style={[styles.chipLabel, { color: theme.ink }]}>{label}</Text>
      {icon && <Icon name={icon} size={18} color={theme.ink} />}
    </TapShape>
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
  return (
    <View accessibilityRole="radiogroup" style={styles.choices}>
      {options.map((option) => (
        <Chip
          key={option.value}
          accessibilityRole="radio"
          aria-checked={option.value === value}
          label={option.label}
          on={option.value === value}
          onPress={() => onChange(option.value)}
        />
      ))}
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
          <Tap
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
            style={styles.segment}>
            <Text
              maxFontSizeMultiplier={1.4}
              style={[styles.segmentLabel, { color: chosen ? theme.ink : theme.quiet }]}>
              {option.label}
            </Text>
            {chosen && <View style={[styles.segmentLine, { backgroundColor: theme.ink }]} />}
          </Tap>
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
    <Tap
      accessibilityRole={leaves ? 'link' : 'button'}
      accessibilityLabel={[label, value, detail].filter(Boolean).join(', ')}
      onPress={onPress}
      style={[wide, styles.link]}>
      {icon && <Icon name={icon} size={24} color={theme.ink} />}
      <View style={styles.title}>
        <Txt kind="strong">{label}</Txt>
        {detail !== undefined && (
          <Txt kind="small" quiet>
            {detail}
          </Txt>
        )}
      </View>
      {value !== undefined && <Txt quiet>{value}</Txt>}
      <Icon name={leaves ? 'open-outline' : 'chevron-forward'} size={20} color={theme.quiet} />
    </Tap>
  );
}

/** A line with a box to fill in, or something else to set, at its end. */
export function FieldRow({
  label,
  detail,
  unit,
  children,
}: {
  label: string;
  detail?: string;
  /** Behind the box. */
  unit?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <View style={styles.title}>
        <Txt>{label}</Txt>
        {detail !== undefined && (
          <Txt kind="small" quiet>
            {detail}
          </Txt>
        )}
      </View>
      {children}
      {unit !== undefined && (
        <Txt aria-hidden quiet>
          {unit}
        </Txt>
      )}
    </View>
  );
}

/** One number about something, with what it is before it, and more about it below. */
export function Fact({ label, value, more }: { label: string; value: string; more?: string | null }) {
  const isTall = isLarge(useZoom());
  return (
    <View accessible style={styles.fact}>
      <View style={isTall ? styles.tallFact : styles.factLine}>
        <Txt style={!isTall && styles.title}>{label}</Txt>
        <Big size={big.line}>{value}</Big>
      </View>
      {more && (
        <Txt kind="small" quiet>
          {more}
        </Txt>
      )}
    </View>
  );
}

type OnOffProps = {
  label: string;
  detail?: string;
  /** What screen readers call it, for when there are more with the same label. */
  spoken?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

/** A line you can tick, on its own or in a list. With `oneOf`, only one line in the list can be. */
export function CheckRow({
  label,
  detail,
  spoken = detail ? `${label}, ${detail}` : label,
  checked,
  oneOf = false,
  disabled = false,
  onChange,
}: OnOffProps & { oneOf?: boolean }) {
  const theme = useTheme();
  const [on, off] = oneOf
    ? (['radio-button-on', 'radio-button-off'] as const)
    : (['checkbox', 'square-outline'] as const);
  return (
    <Tap
      accessibilityRole={oneOf ? 'radio' : 'checkbox'}
      accessibilityLabel={spoken}
      aria-checked={checked}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[wide, styles.check]}>
      <Icon name={checked ? on : off} size={24} color={checked ? theme.ink : theme.quiet} />
      <View style={styles.title}>
        <Txt>{label}</Txt>
        {detail !== undefined && (
          <Txt kind="small" quiet>
            {detail}
          </Txt>
        )}
      </View>
    </Tap>
  );
}

/** A setting that's on or off, and works right away. */
export function SwitchRow({
  label,
  detail,
  spoken = detail ? `${label}, ${detail}` : label,
  checked,
  disabled = false,
  onChange,
}: OnOffProps) {
  return (
    <Tap
      accessibilityRole="switch"
      accessibilityLabel={spoken}
      aria-checked={checked}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[wide, styles.link]}>
      <View style={styles.title}>
        <Txt>{label}</Txt>
        {detail !== undefined && (
          <Txt kind="small" quiet>
            {detail}
          </Txt>
        )}
      </View>
      <Switch on={checked} />
    </Tap>
  );
}

/** Only how it looks. The line that it's on is what you tap. */
function Switch({ on }: { on: boolean }) {
  const theme = useTheme();
  const isStill = useLessMotion();
  const [at] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    if (isStill) at.setValue(on ? 1 : 0);
    else Animated.timing(at, { toValue: on ? 1 : 0, duration: 160, useNativeDriver: true }).start();
  }, [at, on, isStill]);
  const move = {
    transform: [
      { translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) },
      { scale: at.interpolate({ inputRange: [0, 1], outputRange: [2 / 3, 1] }) },
    ],
  };
  return (
    <View aria-hidden style={[styles.track, { borderColor: theme.edge }]}>
      <Animated.View style={[styles.trackOn, { backgroundColor: theme.ink, opacity: at }]} />
      <Animated.View style={[styles.thumb, move, { backgroundColor: on ? theme.card : theme.edge }]} />
    </View>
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
  const isLow = useIsLow();
  const isTyping = useIsTyping();
  const name = useRef<TextInstance>(null);
  const button = useRef<ViewInstance>(null);
  useReaderStart(useContext(PageContext), onTitle ? button : name, back);
  // A title that's a button leaves less room: "Wed, Dec 30, 2025" next to three more buttons, for one.
  const long = title.length > (onTitle ? 14 : 20);
  const words = (
    <Big
      ref={name}
      size={long ? big.line : big.title}
      accessibilityRole={onTitle ? undefined : 'header'}
      numberOfLines={long ? 2 : 1}
      adjustsFontSizeToFit
      style={onTitle ? styles.shrink : styles.title}>
      {title}
    </Big>
  );
  // With the phone on its side, the keyboard leaves room for a box and not much more.
  if (isLow && isTyping) return null;
  return (
    <View style={styles.header}>
      {back && (
        <View style={styles.back}>
          <IconButton label="Back" icon={Platform.OS === 'ios' ? 'chevron-back' : 'arrow-back'} onPress={goBack} />
        </View>
      )}
      {onTitle ? (
        <Tap
          ref={button}
          accessibilityRole="button"
          accessibilityLabel={title} // without this, screen readers try to read the icon too
          accessibilityHint={titleHint}
          onPress={onTitle}
          style={[styles.title, styles.titleButton]}>
          {words}
          <Icon name="chevron-down" size={20} color={theme.ink} />
        </Tap>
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
  const isLow = useIsLow();
  const list = useRef<ScrollViewInstance>(null);
  const boxInSight = useBoxInSight(list);
  const page = useRef<ViewInstance>(null);
  return (
    <KeyboardAvoidingView
      behavior="padding"
      // An iPhone's keyboard covers the line at the bottom of the screen, so the room kept free for that can go.
      keyboardVerticalOffset={Platform.OS === 'ios' ? -insets.bottom : 0}
      style={[styles.page, { backgroundColor: theme.ground, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View ref={page} collapsable={false} style={[styles.column, { paddingTop: insets.top + (isLow ? 0 : 8) }]}>
        <View style={styles.sides}>
          <PageContext value={page}>{header}</PageContext>
        </View>
        {scroll ? (
          <ScrollView
            ref={list}
            {...boxInSight}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={[styles.sides, styles.content, { paddingBottom: insets.bottom + 32 }]}>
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
  body: { fontSize: 16, lineHeight: 24 },
  small: { fontSize: 14, lineHeight: 20 },
  strong: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  big: { fontFamily: display, includeFontPadding: false },
  // With the room between two things on a page, there's more above it than below it.
  heading: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 48, marginTop: 8, marginBottom: -8 },
  headingInside: { minHeight: 32, marginTop: 0, marginBottom: 0 },
  smallHeading: { fontWeight: '600', paddingTop: 16, paddingBottom: 8 },
  notices: { gap: 8 },
  // Takes no room, not even the gap between two lines.
  noNotices: { position: 'absolute' },
  rule: { height: StyleSheet.hairlineWidth, marginRight: -gutter },
  button: { borderRadius: corner.button, borderWidth: 1 },
  smallButton: { alignSelf: 'flex-start', marginVertical: 4 },
  inHeader: { alignSelf: 'center', marginHorizontal: 4 },
  bareButton: { borderWidth: 0, borderRadius: corner.box, marginVertical: 0, marginHorizontal: -12 },
  press: {
    minHeight: 50,
    paddingHorizontal: 15,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  smallPress: { minHeight: 38, minWidth: 48, paddingVertical: 6 },
  barePress: { minHeight: 48, paddingHorizontal: 12 },
  buttonLabel: { fontSize: 16, lineHeight: 24, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  // Two lines in the middle would leave the icon on its own, far to the left.
  besideIcon: { textAlign: 'left' },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 4 },
  chip: { borderRadius: corner.box, borderWidth: 1 },
  chipPress: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minWidth: 46,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  chipLabel: { fontSize: 14, lineHeight: 20, fontWeight: '600', flexShrink: 1 },
  segments: { flexGrow: 0, borderBottomWidth: StyleSheet.hairlineWidth, marginHorizontal: -gutter },
  segmentRow: { paddingHorizontal: gutter - 12 },
  segment: { minHeight: 48, minWidth: 48, paddingHorizontal: 12, justifyContent: 'center' },
  segmentLabel: { fontSize: 16, lineHeight: 24, fontWeight: '600', textAlign: 'center' },
  segmentLine: {
    position: 'absolute',
    bottom: 0,
    left: 12,
    right: 12,
    height: 3,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  link: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingVertical: 8 },
  fact: { minHeight: 48, justifyContent: 'center', paddingVertical: 8 },
  factLine: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  tallFact: { gap: 4 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingVertical: 4 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 48, paddingVertical: 8 },
  track: { width: 52, height: 32, borderRadius: 16, borderWidth: 2, justifyContent: 'center' },
  trackOn: { position: 'absolute', top: -2, bottom: -2, left: -2, right: -2, borderRadius: 16 },
  thumb: { width: 24, height: 24, borderRadius: 12, marginLeft: 2 },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center' },
  back: { marginLeft: -12 },
  title: { flex: 1 },
  titleButton: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48 },
  shrink: { flexShrink: 1 },
  page: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: widest, alignSelf: 'center' },
  sides: { paddingHorizontal: gutter },
  content: { gap: between, paddingTop: 8 },
});
