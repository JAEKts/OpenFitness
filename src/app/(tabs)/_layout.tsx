import { usePathname } from 'expo-router';
import { BottomTabBar, Tabs } from 'expo-router/js-tabs';
import { useState } from 'react';
import { type ColorValue, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddButton } from '@/components/add-button';
import { AddMenu } from '@/components/add-menu';
import { Icon, type IconName } from '@/components/ui';
import { WorkoutBar } from '@/components/workout-bar';
import { dayInText } from '@/lib/dates';
import { useLogTarget } from '@/state/log-target';
import { useIsTyping } from '@/state/typing';
import { mostTabZoom, useIsLow, useTabBarHeight, useTheme, useZoom } from '@/theme';

/** Room in the middle of the tabs for the plus. */
const middle = 60;

/** The one you're on has its icon filled in. */
const tab = (title: string, icon: IconName, filled: IconName) => ({
  title,
  tabBarAccessibilityLabel: title, // without this, screen readers try to read the icon too
  tabBarLabel: function TabLabel({ color }: { color: ColorValue }) {
    // They grow with the phone's text, as far as the longest one fits. That's "Workouts", 4.4 times as wide as it's high.
    const width = (useWindowDimensions().width - middle) / 4;
    const size = Math.min(12 * Math.min(useZoom(), mostTabZoom), width / 4.4);
    const isBeside = useIsLow();
    return (
      <Text
        numberOfLines={1}
        allowFontScaling={false}
        style={[
          styles.label,
          isBeside ? styles.beside : { width, maxWidth: width },
          { color, fontSize: size, lineHeight: Math.ceil(size * 1.33) },
        ]}>
        {title}
      </Text>
    );
  },
  tabBarIcon: function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Icon name={focused ? filled : icon} size={24} color={color as string} />;
  },
});

export default function TabLayout() {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const isLow = useIsLow();
  const { day, setMealId } = useLogTarget();
  const isTyping = useIsTyping(); // then the tabs are away
  const path = usePathname();
  /** The page where the menu was opened. A link, such as a reminder's, can go to another one with the menu still open. */
  const [addingOn, setAddingOn] = useState<string | null>(null);
  if (addingOn !== null && addingOn !== path) setAddingOn(null);
  const height = useTabBarHeight();
  return (
    <>
      <Tabs
        tabBar={(props) => (
          <>
            {!isTyping && <WorkoutBar />}
            <View>
              <BottomTabBar {...props} />
              {!isTyping && (
                <View pointerEvents="box-none" style={[styles.plus, { height }]}>
                  <AddButton label={`Add to ${dayInText(day)}`} onPress={() => setAddingOn(path)} />
                </View>
              )}
            </View>
          </>
        )}
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarLabelPosition: isLow ? 'beside-icon' : 'below-icon',
          tabBarActiveTintColor: theme.ink,
          tabBarInactiveTintColor: theme.quiet,
          tabBarStyle: {
            height: height + bottom,
            paddingTop: isLow ? 0 : 4,
            backgroundColor: theme.card,
            borderTopWidth: 1,
            borderTopColor: theme.cardEdge,
            elevation: 0,
          },
        }}>
        <Tabs.Screen name="index" options={tab('Today', 'today-outline', 'today')} />
        <Tabs.Screen
          name="workouts"
          options={{ ...tab('Workouts', 'barbell-outline', 'barbell'), tabBarItemStyle: { marginRight: middle / 2 } }}
        />
        <Tabs.Screen
          name="food"
          options={{ ...tab('Food', 'nutrition-outline', 'nutrition'), tabBarItemStyle: { marginLeft: middle / 2 } }}
          // Opened from the tab bar, the next food goes in the meal that fits the time of day.
          listeners={{ tabPress: () => setMealId(null) }}
        />
        <Tabs.Screen name="progress" options={tab('Progress', 'stats-chart-outline', 'stats-chart')} />
      </Tabs>
      <AddMenu open={addingOn === path} onClose={() => setAddingOn(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  label: { textAlign: 'center', fontWeight: '600' },
  beside: { marginLeft: 8 },
  plus: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
});
