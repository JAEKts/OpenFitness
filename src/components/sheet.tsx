import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Big, Txt } from '@/components/ui';
import { gutter, useTheme } from '@/theme';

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
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.page}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.shade} />
        <View style={[styles.sheet, { backgroundColor: theme.ground, paddingBottom: insets.bottom + 20 }]}>
          <Big size={20} accessibilityRole="header">
            {title}
          </Big>
          <ScrollView bounces={false} contentContainerStyle={styles.content}>
            {text !== undefined && <Txt quiet>{text}</Txt>}
            <View style={styles.actions}>{children}</View>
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
  content: { gap: 8, paddingTop: 8 },
  actions: { marginTop: 8, gap: 10 },
});
