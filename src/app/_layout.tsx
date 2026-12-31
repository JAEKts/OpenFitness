import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useState } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';

import { LockGate } from '@/components/lock-gate';
import { PageBroke } from '@/components/page-broke';
import { ToastBar } from '@/components/toast';
import { themeFor } from '@/lib/palette';
import { AutoCopies } from '@/state/copies';
import { DatabaseProvider } from '@/state/database';
import { HealthSync } from '@/state/health';
import { LogTargetProvider } from '@/state/log-target';
import { ReminderSync } from '@/state/reminders';
import { useSettings } from '@/state/settings';
import { WidgetSync } from '@/state/widget';
import { display, ThemeContext } from '@/theme';

import { appWindow } from '../../modules/app-window';

SplashScreen.preventAutoHideAsync();

// A page that breaks says so, and the others keep working. The second one is for what's around the pages.
export const unstable_settings = { screenErrorBoundary: PageBroke };
export { PageBroke as ErrorBoundary };

export default function RootLayout() {
  const { theme: wanted, highContrast, clearColors } = useSettings();
  const phones = useColorScheme() === 'dark' ? 'dark' : 'light';
  const look = wanted === 'phone' ? phones : wanted;
  const theme = themeFor({ base: look, highContrast, clearColors });
  const base = look === 'light' ? DefaultTheme : DarkTheme;
  const [fontReady, fontProblem] = useFonts({ [display]: ArchivoBlack_400Regular });
  const [dataReady, setDataReady] = useState(false);
  const onDataReady = useCallback(() => setDataReady(true), []);
  const ready = dataReady && (fontReady || fontProblem !== null);

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.ground);
  }, [theme.ground]);

  // So what the phone draws in the app goes along with it, such as menus over selected text. Browsers have no such thing.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Appearance.setColorScheme(wanted === 'phone' ? 'auto' : wanted === 'light' ? 'light' : 'dark');
  }, [wanted]);

  useEffect(() => {
    appWindow?.matchButtons(look !== 'light').catch(() => {});
  }, [look]);

  return (
    <ThemeProvider
      value={{
        ...base,
        colors: { ...base.colors, background: theme.ground, card: theme.ground, text: theme.ink, border: theme.line },
      }}>
      <StatusBar style={look === 'light' ? 'dark' : 'light'} />
      <ThemeContext.Provider value={theme}>
        <DatabaseProvider onReady={onDataReady}>
          <LockGate>
            <LogTargetProvider>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.ground } }} />
              <ToastBar />
              <AutoCopies />
              <HealthSync />
              <ReminderSync />
              <WidgetSync />
            </LogTargetProvider>
          </LockGate>
        </DatabaseProvider>
      </ThemeContext.Provider>
    </ThemeProvider>
  );
}
