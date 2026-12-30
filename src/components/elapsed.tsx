import { useEffect, useState } from 'react';

import { Txt } from '@/components/ui';
import { showClock } from '@/lib/numbers';

/** Time since something started, ticking. It counts from the saved start, so closing the app is fine. */
export function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = (now - Date.parse(since)) / 1000;
  const minutes = Math.floor(seconds / 60);
  return (
    <Txt
      quiet
      accessibilityLabel={`Time so far, ${minutes === 1 ? '1 minute' : `${minutes} minutes`}`}
      style={{ fontVariant: ['tabular-nums'] }}>
      {showClock(seconds)}
    </Txt>
  );
}
