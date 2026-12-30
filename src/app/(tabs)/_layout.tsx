import Ionicons from '@expo/vector-icons/Ionicons';
import { BottomTabBar, Tabs } from 'expo-router/js-tabs';
import { type ColorValue, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '@/components/ui';
import { WorkoutBar } from '@/components/workout-bar';
import { useLogTarget } from '@/state/log-target';
import { mostTabZoom, tabBarHeight, useTheme, useZoom } from '@/theme';

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarAccessibilityLabel: title, // without this, screen readers try to read the icon too
  tabBarLabel: function TabLabel({ color }: { color: ColorValue }) {
    return (
      <Text numberOfLines={1} maxFontSizeMultiplier={mostTabZoom} style={[styles.label, { color }]}>
        {title}
      </Text>
    );
  },
  tabBarIcon: function TabIcon({ color }: { color: ColorValue }) {
    return <Ionicons name={icon} size={24} color={color as string} />;
  },
});

export default function TabLayout() {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const zoom = useZoom();
  const { setMealId } = useLogTarget();
  return (
    <Tabs
      tabBar={(props) => (
        <>
          <WorkoutBar />
          <BottomTabBar {...props} />
        </>
      )}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: theme.ink,
        tabBarInactiveTintColor: theme.quiet,
        tabBarStyle: {
          height: tabBarHeight(zoom) + bottom,
          paddingTop: 4,
          backgroundColor: theme.ground,
          borderTopColor: theme.line,
        },
      }}>
      <Tabs.Screen name="index" options={tab('Today', 'today-outline')} />
      <Tabs.Screen name="workouts" options={tab('Workouts', 'barbell-outline')} />
      <Tabs.Screen
        name="food"
        options={tab('Food', 'nutrition-outline')}
        // Opened from the tab bar, the next food goes in the meal that fits the time of day.
        listeners={{ tabPress: () => setMealId(null) }}
      />
      <Tabs.Screen name="progress" options={tab('Progress', 'stats-chart-outline')} />
    </Tabs>
  );
}

const styles = StyleSheet.create({ label: { fontSize: 12, lineHeight: 16, fontWeight: '600' } });
