import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ExerciseList } from '@/components/exercise-list';
import { History } from '@/components/history';
import { StartWorkout } from '@/components/start-workout';
import { Header, IconButton, Page, Segments } from '@/components/ui';
import { openPage } from '@/lib/open-page';

const views = [
  { value: 'start', label: 'Start' },
  { value: 'history', label: 'History' },
  { value: 'exercises', label: 'Exercises' },
] as const;
type Part = (typeof views)[number]['value'];
const openExercise = (id: string) => openPage({ pathname: '/exercise/[id]', params: { id } });

export default function Workouts() {
  const { view = 'start' } = useLocalSearchParams<{ view?: Part }>();
  const [calendar, setCalendar] = useState(false);

  return (
    <Page
      scroll={false}
      header={
        <>
          <Header title="Workouts">
            {view === 'history' && (
              <>
                <IconButton label="Log a past workout" icon="add" onPress={() => openPage('/past-workout')} />
                <IconButton
                  label={calendar ? 'Hide calendar' : 'Show calendar'}
                  icon={calendar ? 'calendar' : 'calendar-outline'}
                  onPress={() => setCalendar(!calendar)}
                />
              </>
            )}
          </Header>
          <Segments options={[...views]} value={view} onChange={(next) => router.setParams({ view: next })} />
        </>
      }>
      <View style={{ flex: 1, paddingTop: view === 'exercises' ? 8 : 0 }}>
        {view === 'start' && <StartWorkout />}
        {view === 'history' && <History calendar={calendar} />}
        {view === 'exercises' && <ExerciseList onPress={({ id }) => openExercise(id)} onMade={openExercise} />}
      </View>
    </Page>
  );
}
