import { useEffect, useState } from 'react';
import { View } from 'react-native';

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
    // The ticking stays inside, or a screen reader would say every second.
    <View accessible accessibilityLabel={`Time so far, ${minutes === 1 ? '1 minute' : `${minutes} minutes`}`}>
      <Txt aria-hidden quiet style={{ fontVariant: ['tabular-nums'] }}>
        {showClock(seconds)}
      </Txt>
    </View>
  );
}
