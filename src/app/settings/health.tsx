import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { healthConnect } from '../../../modules/health-connect';
import { Section } from '@/components/section';
import { CheckRow, Header, LinkRow, Notices, Page, Rule, Txt } from '@/components/ui';
import { allShares, type Share, shares, sharesOf } from '@/lib/health-shares';
import { useHealthShares } from '@/state/health';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

const refused = 'Android didn’t allow that. You can still allow it in Health Connect.';

/** Sharing with the other health apps on the phone. Android's own page about the permissions also leads here. */
export default function HealthSettings() {
  const theme = useTheme();
  const { healthShares, healthTakes } = useSettings();
  const { start, stop, startTaking, stopTaking, look } = useHealthShares();
  const chosen = sharesOf(healthShares);
  const [busy, setBusy] = useState<{ share: Share; done: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // Again when you come back from Android's own page about it, where you can take all of this back.
  useEffect(() => {
    if (healthConnect === null) return;
    look();
    const listener = AppState.addEventListener('change', (state) => state === 'active' && look());
    return () => listener.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- "look" is another one each time, and does the same
  }, []);

  async function change(share: Share, on: boolean) {
    setProblem(null);
    setBusy({ share, done: 0 });
    const wrong = on ? await start(share, (done) => setBusy({ share, done })) : await stop(share);
    setBusy(null);
    if (wrong !== null) setProblem(wrong === 'no' ? refused : `Health Connect says: ${wrong}`);
  }

  async function changeTaking(on: boolean) {
    setProblem(null);
    if (!on) stopTaking();
    else if (!(await startTaking())) setProblem(refused);
  }

  return (
    <Page header={<Header back title="Health Connect" />}>
      <Txt quiet>
        Where the health apps on your phone share with each other. You choose there which app sees what. What it does
        with that is up to the app.
      </Txt>
      {healthConnect === null ? (
        <Txt>Your phone doesn’t have it. It comes with Android 14 and newer.</Txt>
      ) : (
        <>
          <Section title="What other apps can get">
            {allShares.map((share) => (
              <CheckRow
                key={share}
                label={shares[share].label}
                detail={busy?.share === share && busy.done > 0 ? `${Math.round(busy.done * 100)}% shared` : undefined}
                checked={chosen.includes(share) || busy?.share === share}
                disabled={busy !== null}
                onChange={(on) => change(share, on)}
              />
            ))}
            <Txt quiet>Also from before today. Turning one off takes it all out again.</Txt>
          </Section>
          <Rule />
          <Section title="What this app takes over">
            <CheckRow
              label="Weight and body fat"
              detail="From another app, such as a smart scale’s, on days without your own"
              checked={healthTakes}
              onChange={changeTaking}
            />
          </Section>
          <Notices>{problem !== null && <Txt style={{ color: theme.problem }}>{problem}</Txt>}</Notices>
          <Rule />
          <LinkRow
            label="Open Health Connect"
            detail="What’s in it, and which apps can see it"
            onPress={() => healthConnect?.openSettings()}
          />
        </>
      )}
    </Page>
  );
}
