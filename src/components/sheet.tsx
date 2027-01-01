import {
  type ReactNode,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Animated,
  Easing,
  type GestureResponderEvent,
  Keyboard,
  type LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  type TextInstance,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Big, big, IconButton, Txt } from '@/components/ui';
import { useLessMotion } from '@/lib/less-motion';
import { sheetOpened } from '@/lib/open-page';
import { readFrom } from '@/lib/screen-reader';
import { between, gutter, useTheme, widest } from '@/theme';

/** The sheet that's on the screen, until it's completely gone. */
let onScreen: string | null = null;
const listeners = new Set<() => void>();

function setOnScreen(id: string | null) {
  onScreen = id;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * An iPhone leaves out a sheet that opens while another one is still closing, without a word. So when one
 * question follows another, the second one waits for its turn.
 */
function useTurn(open: boolean) {
  const id = useId();
  const turn = useSyncExternalStore(
    subscribe,
    () => onScreen,
    () => null,
  );
  const isMine = turn === id;
  const pass = useCallback(() => {
    if (onScreen === id) setOnScreen(null);
  }, [id]);

  useEffect(() => {
    if (open && turn === null) setOnScreen(id);
  }, [open, turn, id]);
  useEffect(() => {
    if (open || !isMine) return;
    const timer = setTimeout(pass, 1000); // in case the phone never says that it's gone
    return () => clearTimeout(timer);
  }, [open, isMine, pass]);
  useEffect(() => pass, [pass]);

  return { isMine, pass };
}

type Drag = { from: number; at: number; y: number; speed: number };

/**
 * How a sheet comes up and goes away: it slides, and a swipe takes it down too. It's on the screen for a bit longer
 * than it's wanted. Where animations are off, it's just there and then gone.
 */
function useSlide(isWanted: boolean, onClose: () => void) {
  const isStill = useLessMotion();
  const window = useWindowDimensions().height;
  const [isThere, setThere] = useState(false);
  if (isWanted && !isThere) setThere(true);
  /** Zero until it's measured. */
  const [height, setHeight] = useState(0);
  /** How far below its place it is. */
  const [down] = useState(() => new Animated.Value(window));
  const touch = useRef({ x: 0, y: 0 });
  const drag = useRef<Drag | null>(null);

  const slide = useEffectEvent((to: number, then?: () => void) =>
    Animated.timing(down, {
      toValue: to,
      duration: isStill ? 0 : to === 0 ? 260 : 180,
      easing: to === 0 ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => finished && then?.()),
  );
  const isMeasured = height > 0;
  useEffect(() => {
    if (!isThere) return;
    const hide = () => {
      setThere(false);
      setHeight(0);
      down.setValue(window);
    };
    if (isWanted) isMeasured && slide(0);
    else if (isMeasured) slide(height, hide);
    else hide();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- what's on it can get higher while it's open
  }, [isWanted, isThere, isMeasured]);

  return {
    isThere,
    place: { transform: [{ translateY: down }] },
    shade: {
      opacity: down.interpolate({ inputRange: [0, Math.max(1, height)], outputRange: [1, 0], extrapolate: 'clamp' }),
    },
    onLayout: ({ nativeEvent }: LayoutChangeEvent) => {
      if (!isMeasured) down.setValue(nativeEvent.layout.height);
      setHeight(nativeEvent.layout.height);
    },
    /** For what you can swipe: its top, and all of it when there's nothing on it to scroll. */
    handle: {
      // The modal takes every touch that nothing in it wants, and after that it's too late to ask for one. A button on
      // here still comes first.
      onStartShouldSetResponder: () => true,
      onStartShouldSetResponderCapture: ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
        touch.current = { x: pageX, y: pageY };
        return false;
      },
      onMoveShouldSetResponderCapture: ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) =>
        pageY - touch.current.y > 6 && pageY - touch.current.y > Math.abs(pageX - touch.current.x),
      onResponderGrant: ({ nativeEvent: { pageY, timestamp } }: GestureResponderEvent) => {
        drag.current = { from: pageY, at: timestamp, y: pageY, speed: 0 };
      },
      onResponderMove: ({ nativeEvent: { pageY, timestamp } }: GestureResponderEvent) => {
        if (!drag.current) return;
        const { from, at, y } = drag.current;
        drag.current = { from, at: timestamp, y: pageY, speed: (pageY - y) / Math.max(1, timestamp - at) };
        down.setValue(Math.max(0, pageY - from));
      },
      onResponderRelease: () => {
        const { from, y, speed } = drag.current ?? { from: 0, y: 0, speed: 0 };
        drag.current = null;
        // Far enough, or quick enough.
        if (y - from > height / 3 || speed > 0.5) onClose();
        else Animated.timing(down, { toValue: 0, duration: 150, useNativeDriver: true }).start();
      },
      onResponderTerminate: () => {
        drag.current = null;
        Animated.timing(down, { toValue: 0, duration: 150, useNativeDriver: true }).start();
      },
    },
  };
}

/** A short question or a few choices, from the bottom of the screen. */
export function Sheet({
  open,
  onClose,
  title,
  text,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  text?: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isMine, pass } = useTurn(open);
  const { isThere, place, shade, onLayout, handle } = useSlide(open && (isMine || Platform.OS !== 'ios'), onClose);
  const name = useRef<TextInstance>(null);
  /** How high what's on it is, and how much of that is in sight. When all of it is, there's nothing to scroll. */
  const list = useRef({ height: 0, seen: 0 });
  const isShort = () => list.current.height <= list.current.seen + 1;
  /** By itself, a screen reader starts with the X. The wait is until the sheet is in place. */
  const startAtTitle = () => {
    setTimeout(() => readFrom(name.current), 300);
  };
  useEffect(() => {
    if (!isThere) return;
    Keyboard.dismiss(); // it would stay in front of the sheet
    return sheetOpened();
  }, [isThere]);

  // While it slides away, it has to keep saying what it was about.
  const now = { title, text, children };
  const [last, setLast] = useState(now);
  if (open && (last.title !== title || last.text !== text || last.children !== children)) setLast(now);
  const shown = open ? now : last;

  return (
    <Modal
      visible={isThere}
      transparent
      animationType="none"
      onShow={startAtTitle}
      onRequestClose={onClose}
      onDismiss={pass}>
      <View style={[styles.page, { paddingLeft: insets.left, paddingRight: insets.right }]}>
        <Animated.View style={[styles.shade, shade]}>
          {/* The X does the same, so this one is only for fingers. */}
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View
          onLayout={onLayout}
          style={[
            styles.sheet,
            { backgroundColor: theme.card, borderColor: theme.cardEdge, paddingBottom: insets.bottom + 16 },
            place,
          ]}>
          <View {...handle} collapsable={false}>
            <View style={[styles.handle, { backgroundColor: theme.edge }]} />
            <View style={styles.head}>
              <Big ref={name} size={big.line} accessibilityRole="header" style={styles.title}>
                {shown.title}
              </Big>
              <IconButton label="Close" icon="close" onPress={onClose} />
            </View>
          </View>
          {/* It has to stay the same view all the time: when Android swaps it while it slides in, what's on it can go. */}
          <View
            {...handle}
            onStartShouldSetResponder={isShort}
            onMoveShouldSetResponderCapture={(event) => isShort() && handle.onMoveShouldSetResponderCapture(event)}
            collapsable={false}
            style={styles.scroll}>
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={(_, height) => {
                list.current.height = height;
              }}
              onLayout={({ nativeEvent }) => {
                list.current.seen = nativeEvent.layout.height;
              }}
              contentContainerStyle={styles.content}>
              {shown.text !== undefined && <Txt quiet>{shown.text}</Txt>}
              {shown.children}
            </ScrollView>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'flex-end' },
  // Behind the sheet as well, so its rounded corners show.
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  sheet: {
    width: '100%',
    maxWidth: widest,
    maxHeight: '88%',
    alignSelf: 'center',
    paddingHorizontal: gutter,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  handle: { width: 32, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, marginRight: -12 },
  title: { flex: 1 },
  // What's on it runs to its edges, so a ripple does too.
  scroll: { flexShrink: 1, marginHorizontal: -gutter },
  content: { gap: between, paddingHorizontal: gutter, paddingTop: 4 },
});
