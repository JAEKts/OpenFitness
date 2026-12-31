import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { getMeals, later, mealAt } from '@/db/meals';
import { type Day, today } from '@/lib/dates';
import { useQuery } from '@/state/database';
import { useRepeats } from '@/state/repeats';

type LogTarget = {
  day: Day;
  isToday: boolean;
  setDay: (day: Day) => void;
  /** Goes to a day that's further away, and shows it from the top. */
  openDay: (day: Day) => void;
  /** Goes up every time that happens. */
  opened: number;
  /** One of the meals, or `later.id` for food that gets a meal afterwards. */
  mealId: string;
  /** Null goes back to the meal that fits the time of day. */
  setMealId: (id: string | null) => void;
  /** Goes up with every food that's logged from its own page. */
  logged: number;
  countLogged: () => void;
};

/** Come back to the app after this long, and it's about today and the meal that fits the time again. */
const awhile = 30 * 60_000;

const LogTargetContext = createContext<LogTarget | null>(null);

/** Which day the app is showing, and which meal the next food goes in. */
export function LogTargetProvider({ children }: { children: ReactNode }) {
  // Null means "whatever today is", so leaving the app open overnight never logs to yesterday.
  const [chosenDay, setChosenDay] = useState<Day | null>(null);
  const [chosenMeal, setChosenMeal] = useState<string | null>(null);
  const [opened, setOpened] = useState(0);
  const [logged, setLogged] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const leftAt = useRef<number | null>(null);

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 60_000);
    const opened = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        leftAt.current ??= Date.now();
        return;
      }
      if (leftAt.current !== null && Date.now() - leftAt.current > awhile) {
        setChosenDay(null);
        setChosenMeal(null);
      }
      leftAt.current = null;
      refresh();
    });
    return () => {
      clearInterval(timer);
      opened.remove();
    };
  }, []);

  const currentDay = today();
  useRepeats(currentDay);
  const day = chosenDay ?? currentDay;
  const setDay = (next: Day) => setChosenDay(next === today() ? null : next);
  const meals = useQuery(({ db }) => getMeals(db), []);
  // It can be deleted in the meantime.
  const isThere = chosenMeal === later.id || meals.some(({ id }) => id === chosenMeal);
  return (
    <LogTargetContext.Provider
      value={{
        day,
        isToday: day === today(),
        setDay,
        openDay: (next) => {
          setDay(next);
          setOpened((count) => count + 1);
        },
        opened,
        mealId: isThere ? chosenMeal! : mealAt(meals, now.getHours()),
        setMealId: setChosenMeal,
        logged,
        countLogged: () => setLogged((count) => count + 1),
      }}>
      {children}
    </LogTargetContext.Provider>
  );
}

export function useLogTarget(): LogTarget {
  const target = useContext(LogTargetContext);
  if (!target) throw new Error('This screen needs to be inside LogTargetProvider');
  return target;
}
