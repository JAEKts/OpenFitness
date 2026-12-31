import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useEffect } from 'react';
import { AppState, BackHandler, Modal, StyleSheet, View } from 'react-native';

import { Big, Button } from '@/components/ui';
import { useLock } from '@/state/lock';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

import { appWindow } from '../../modules/app-window';

/** Keeps what's in the app out of sight until you've shown that it's you, if you asked for that in the settings. */
export function LockGate({ children }: { children: ReactNode }) {
  const { isLocked, unlock } = useLock();
  const { lockAfter, hideInRecents } = useSettings();
  const isPrivate = lockAfter !== null || hideInRecents;
  useEffect(() => {
    appWindow?.hideInRecents(isPrivate).catch(() => {});
  }, [isPrivate]);

  return (
    <>
      <View
        style={[styles.app, isLocked && styles.hidden]}
        aria-hidden={isLocked}
        importantForAccessibility={isLocked ? 'no-hide-descendants' : 'auto'}>
        {children}
      </View>
      {/* A window of its own, or an open question from the page below would stay in front of it. */}
      <Modal visible={isLocked} animationType="none" onRequestClose={BackHandler.exitApp}>
        <LockPage unlock={unlock} />
      </Modal>
    </>
  );
}

function LockPage({ unlock }: { unlock: () => void }) {
  const theme = useTheme();
  // Asks right away, or as soon as you're back in the app.
  useEffect(() => {
    if (AppState.currentState === 'active') unlock();
    const listener = AppState.addEventListener('change', (state) => state === 'active' && unlock());
    return () => listener.remove();
  }, [unlock]);

  return (
    <View style={[styles.lock, { backgroundColor: theme.ground }]}>
      <Ionicons name="lock-closed" size={40} color={theme.ink} />
      <Big size={28} accessibilityRole="header">
        OpenFitness
      </Big>
      <View style={styles.button}>
        <Button label="Unlock" onPress={unlock} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  hidden: { opacity: 0 },
  lock: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  button: { alignSelf: 'stretch', maxWidth: 320, width: '100%', marginHorizontal: 'auto', marginTop: 14 },
});
