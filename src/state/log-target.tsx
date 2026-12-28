import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { type Day, mealForHour, today } from '@/lib/dates';

type LogTarget = {
  day: Day;
  isToday: boolean;
  setDay: (day: Day) => void;
  mealId: string;
  /** Null goes back to the meal that fits the time of day. */
  setMealId: (id: string | null) => void;
};

const LogTargetContext = createContext<LogTarget | null>(null);

/** Which day the app is showing, and which meal the next food goes in. */
export function LogTargetProvider({ children }: { children: ReactNode }) {
  // Null means "whatever today is", so leaving the app open overnight never logs to yesterday.
  const [chosenDay, setChosenDay] = useState<Day | null>(null);
  const [chosenMeal, setChosenMeal] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 60_000);
    const opened = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => {
      clearInterval(timer);
      opened.remove();
    };
  }, []);

  const day = chosenDay ?? today();
  return (
    <LogTargetContext.Provider
      value={{
        day,
        isToday: day === today(),
        setDay: (next) => setChosenDay(next === today() ? null : next),
        mealId: chosenMeal ?? mealForHour(now.getHours()),
        setMealId: setChosenMeal,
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
