import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

/** The setup's pages sit together, so leaving it from any of them goes straight to Today. */
export default function SetupLayout() {
  const theme = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.ground } }} />;
}
