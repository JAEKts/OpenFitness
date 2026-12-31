import { type ReactNode, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, type TextInstance, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Big, IconButton, Txt } from '@/components/ui';
import { sheetOpened } from '@/lib/open-page';
import { readFrom } from '@/lib/screen-reader';
import { gutter, useTheme } from '@/theme';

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
  const name = useRef<TextInstance>(null);
  /** By itself, a screen reader starts with the X. The wait is until the sheet is in place. */
  const startAtTitle = () => {
    setTimeout(() => readFrom(name.current), 300);
  };
  useEffect(() => {
    if (!open) return;
    Keyboard.dismiss(); // it would stay in front of the sheet
    return sheetOpened();
  }, [open]);

  // An iPhone shows it for a moment longer while it closes, so it has to keep saying what it was about.
  const now = { title, text, children };
  const [last, setLast] = useState(now);
  if (open && (last.title !== title || last.text !== text || last.children !== children)) setLast(now);
  const shown = open ? now : last;

  return (
    <Modal
      visible={open && (isMine || Platform.OS !== 'ios')}
      transparent
      animationType="fade"
      onShow={startAtTitle}
      onRequestClose={onClose}
      onDismiss={pass}>
      <View style={styles.page}>
        {/* The X does the same, so this one is only for fingers. */}
        <Pressable accessible={false} importantForAccessibility="no" onPress={onClose} style={styles.shade} />
        <View style={[styles.sheet, { backgroundColor: theme.ground, paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.head}>
            <Big ref={name} size={20} accessibilityRole="header" style={styles.title}>
              {shown.title}
            </Big>
            <View style={styles.close}>
              <IconButton label="Close" icon="close" onPress={onClose} />
            </View>
          </View>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {shown.text !== undefined && <Txt quiet>{shown.text}</Txt>}
            <View style={styles.actions}>{shown.children}</View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'flex-end' },
  // Behind the sheet as well, so its rounded corners show.
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  sheet: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '85%',
    alignSelf: 'center',
    padding: gutter,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1 },
  // The X lines up with the title and with the edge of the buttons below it.
  close: { marginTop: -12, marginRight: -12, marginBottom: -8 },
  content: { gap: 8, paddingTop: 8 },
  actions: { marginTop: 8, gap: 10 },
});
