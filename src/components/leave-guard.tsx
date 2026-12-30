import { usePreventRemove } from 'expo-router';
import { useState } from 'react';

import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui';

/**
 * For a page that only saves with its button: going back with something changed asks first. `leave` goes
 * without asking, once it's saved. `question` has to be on the page.
 */
export function useLeaveGuard(content: unknown) {
  const now = JSON.stringify(content);
  const [untouched] = useState(now);
  const [isDone, setIsDone] = useState(false);
  const [goOn, setGoOn] = useState<(() => void) | null>(null);
  const letGo = usePreventRemove(now !== untouched && !isDone, ({ repeat }) => setGoOn(() => repeat));

  function leave(how: () => void) {
    setGoOn(null);
    setIsDone(true);
    letGo();
    how();
  }
  const question = (
    <Sheet
      open={goOn !== null}
      onClose={() => setGoOn(null)}
      title="Leave without saving?"
      text="What you changed on this page will be gone.">
      <Button label="Stay here" onPress={() => setGoOn(null)} />
      <Button look="outlined" label="Leave" onPress={() => goOn && leave(goOn)} />
    </Sheet>
  );
  return { leave, question };
}
