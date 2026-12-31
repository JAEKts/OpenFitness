import type { Href } from 'expo-router';
import { View } from 'react-native';

import { Header, type IconName, LinkRow, Page, Rule } from '@/components/ui';
import { getMeals } from '@/db/meals';
import { getAbout, getUnits, getUsualRest } from '@/db/profile';
import { getTargets } from '@/db/targets';
import { appVersion } from '@/lib/about-app';
import { dayInText, today } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { progressNames, progressParts, todayNames, todayParts } from '@/lib/parts';
import { showRest } from '@/lib/rest';
import { type Settings, themeNames } from '@/lib/settings';
import { capital, withAnd } from '@/lib/text';
import { showHeight, type Units } from '@/lib/units';
import { useQuery } from '@/state/database';
import { useSettings } from '@/state/settings';

/** Everything that can be set, by page, with what it's set to now. */
export default function SettingsPage() {
  const { about, targets, units, rest, meals } = useQuery(
    ({ db }) => ({
      about: getAbout(db),
      targets: getTargets(db, today()),
      units: getUnits(db),
      rest: getUsualRest(db),
      meals: getMeals(db),
    }),
    [],
  );
  const own = useSettings();

  const pages: { icon: IconName; label: string; detail: string; to: Href }[] = [
    {
      icon: 'person-outline',
      label: 'About you',
      detail:
        about.age !== null && about.heightCm !== null
          ? `${about.age} years, ${showHeight(about.heightCm, units.height)}`
          : 'Not filled in yet',
      to: '/setup',
    },
    {
      icon: 'flag-outline',
      label: 'Daily targets',
      detail: targets ? `${showNumber(targets.kcal)} kcal` : 'Not set',
      to: '/targets',
    },
    {
      icon: 'today-outline',
      label: 'Today',
      detail:
        capital(
          todayParts
            .shown(own.todayParts)
            .map((part) => todayNames[part].toLowerCase())
            .join(', '),
        ) || 'Only calories and macros',
      to: '/settings/today',
    },
    {
      icon: 'barbell-outline',
      label: 'Workouts',
      detail: rest === 0 ? 'No rest timer' : `Rest for ${showRest(rest)}`,
      to: '/settings/workouts',
    },
    {
      icon: 'restaurant-outline',
      label: 'Food',
      detail: meals.map(({ name }) => name).join(', '),
      to: '/settings/food',
    },
    {
      icon: 'stats-chart-outline',
      label: 'Progress',
      detail:
        own.progressParts === null
          ? 'What it shows, and in what order'
          : capital(
              progressParts
                .shown(own.progressParts)
                .map((part) => progressNames[part].toLowerCase())
                .join(', '),
            ) || 'Only what stands out',
      to: '/settings/progress',
    },
    { icon: 'contrast-outline', label: 'Appearance', detail: themeNames[own.theme], to: '/settings/appearance' },
    {
      icon: 'accessibility-outline',
      label: 'Accessibility',
      detail: describeAccess(own),
      to: '/settings/accessibility',
    },
    { icon: 'scale-outline', label: 'Units', detail: describeUnits(units), to: '/settings/units' },
    { icon: 'lock-closed-outline', label: 'Privacy', detail: describePrivacy(own), to: '/settings/privacy' },
    {
      icon: 'save-outline',
      label: 'Your data',
      detail: own.lastCopy === null ? 'Copies, export and import' : `Last copy ${dayInText(own.lastCopy)}`,
      to: '/settings/data',
    },
    { icon: 'information-circle-outline', label: 'About', detail: `Version ${appVersion}`, to: '/settings/about' },
  ];

  return (
    <Page header={<Header back title="Settings" />}>
      {pages.map(({ to, ...row }, i) => (
        <View key={row.label}>
          {i > 0 && <Rule />}
          <LinkRow {...row} onPress={() => openPage(to)} />
        </View>
      ))}
    </Page>
  );
}

function describeAccess({ highContrast, clearColors, touchBuzz }: Settings): string {
  const changed = [highContrast && 'high contrast', clearColors && 'clearer colors', !touchBuzz && 'no vibration'];
  return capital(withAnd(changed.filter(Boolean).join(', '))) || 'Contrast, colors and vibration';
}

const describeUnits = ({ weight, distance, height }: Units): string =>
  [
    weight === 'lb' ? 'Pounds' : 'Kilograms',
    distance === 'mi' ? 'miles' : 'kilometers',
    height === 'ft' ? 'feet' : 'centimeters',
  ].join(', ');

const describePrivacy = ({ lockAfter, hideInRecents }: Settings): string =>
  lockAfter !== null ? 'Locked when you’re away' : hideInRecents ? 'Hidden in recent apps' : 'Not locked';
