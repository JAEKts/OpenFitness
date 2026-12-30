import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';

import { PageBroke } from '@/components/page-broke';
import { ToastBar } from '@/components/toast';
import { DatabaseProvider } from '@/state/database';
import { LogTargetProvider } from '@/state/log-target';
import { display, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();

// A page that breaks says so, and the others keep working. The second one is for what's around the pages.
export const unstable_settings = { screenErrorBoundary: PageBroke };
export { PageBroke as ErrorBoundary };

export default function RootLayout() {
  const theme = useTheme();
  const base = useColorScheme() === 'dark' ? DarkTheme : DefaultTheme;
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

  return (
    <ThemeProvider
      value={{
        ...base,
        colors: { ...base.colors, background: theme.ground, card: theme.ground, text: theme.ink, border: theme.line },
      }}>
      <StatusBar style="auto" />
      <DatabaseProvider onReady={onDataReady}>
        <LogTargetProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.ground } }} />
          <ToastBar />
        </LogTargetProvider>
      </DatabaseProvider>
    </ThemeProvider>
  );
}
