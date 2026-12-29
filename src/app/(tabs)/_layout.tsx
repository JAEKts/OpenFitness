import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '@/components/ui';
import { useLogTarget } from '@/state/log-target';
import { useTheme } from '@/theme';

const icon = (name: IconName) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Ionicons name={name} size={24} color={color as string} />;
  };

export default function TabLayout() {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { setMealId } = useLogTarget();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: theme.ink,
        tabBarInactiveTintColor: theme.quiet,
        tabBarLabelStyle: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
        tabBarStyle: {
          height: 60 + bottom,
          paddingTop: 4,
          backgroundColor: theme.ground,
          borderTopColor: theme.line,
        },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: icon('today-outline') }} />
      <Tabs.Screen name="workouts" options={{ title: 'Workouts', tabBarIcon: icon('barbell-outline') }} />
      <Tabs.Screen
        name="food"
        options={{ title: 'Food', tabBarIcon: icon('nutrition-outline') }}
        // Opened from the tab bar, the next food goes in the meal that fits the time of day.
        listeners={{ tabPress: () => setMealId(null) }}
      />
      <Tabs.Screen name="progress" options={{ title: 'Progress', tabBarIcon: icon('stats-chart-outline') }} />
    </Tabs>
  );
}
