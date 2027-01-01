import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';

import { Card, Rows } from '@/components/card';
import { Section } from '@/components/section';
import { Sheet } from '@/components/sheet';
import { Button, Choice, Header, LinkRow, Notices, Page, SwitchRow, Txt } from '@/components/ui';
import { getOnlineLookup } from '@/db/profile';
import { changeSettings } from '@/db/settings';
import { sourceCode } from '@/lib/about-app';
import { openPage } from '@/lib/open-page';
import type { Settings } from '@/lib/settings';
import { useBackup, useQuery, useSave } from '@/state/database';
import { canLock } from '@/state/lock';
import { stopRest } from '@/state/rest';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

const waits = { '0': 'Right away', '1': 'After a minute', '10': 'After 10 minutes' } as const;

export default function Privacy() {
  const theme = useTheme();
  const save = useSave();
  const backup = useBackup();
  const online = useQuery(({ db }) => getOnlineLookup(db), []);
  const { lockAfter, hideInRecents, healthShares } = useSettings();
  const [hasLock, setHasLock] = useState(true);
  const [isAsking, setIsAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const change = (changes: Partial<Settings>) => save(({ db }) => changeSettings(db, changes));

  // Looks again when you come back from the phone's settings.
  useEffect(() => {
    const look = () => canLock().then(setHasLock, () => setHasLock(false));
    look();
    const listener = AppState.addEventListener('change', (state) => state === 'active' && look());
    return () => listener.remove();
  }, []);

  async function deleteEverything() {
    setIsAsking(false);
    setProblem(null);
    try {
      await backup.erase();
    } catch (error) {
      setProblem((error as Error).message);
      return;
    }
    stopRest();
    router.dismissTo('/');
  }

  return (
    <Page header={<Header back title="Privacy" />}>
      <Section title="Lock the app">
        <Rows>
          <SwitchRow
            label="Fingerprint, face or PIN"
            detail={
              hasLock ? 'The same one that unlocks your phone' : 'Set a screen lock in your phone’s settings first'
            }
            checked={lockAfter !== null}
            disabled={!hasLock && lockAfter === null}
            onChange={(on) => change({ lockAfter: on ? 1 : null })}
          />
          {lockAfter !== null && (
            <View style={styles.wait}>
              <Txt>When you’ve been out of the app</Txt>
              <Choice
                options={(['0', '1', '10'] as const).map((value) => ({ value, label: waits[value] }))}
                value={String(lockAfter) as keyof typeof waits}
                onChange={(next) => change({ lockAfter: Number(next) as 0 | 1 | 10 })}
              />
            </View>
          )}
          {Platform.OS === 'android' && lockAfter === null && (
            <SwitchRow
              label="Hide it in recent apps"
              detail={
                Number(Platform.Version) >= 33
                  ? 'The phone shows no picture of what’s in it there. With the lock on, it never does.'
                  : 'The phone shows no picture of what’s in it there. It also stops screenshots.'
              }
              checked={hideInRecents}
              onChange={(on) => change({ hideInRecents: on })}
            />
          )}
        </Rows>
      </Section>
      <Section title="What leaves the phone">
        <Card>
          <Txt>
            Nothing you log. The app goes online for food that isn’t in its own lists, and for the page of a recipe when
            you give it a link.{' '}
            {online ? 'Open Food Facts sees what you search for or scan.' : 'You’ve turned the first one off.'}
          </Txt>
          <Txt kind="small" quiet>
            {healthShares && 'What you share with Health Connect goes to the apps that you allow there. '}
            If your phone makes backups of its own, they can include what you log.
          </Txt>
        </Card>
        <Rows>
          <LinkRow
            label="Look food up online"
            value={online ? 'On' : 'Off'}
            onPress={() => openPage('/settings/food')}
          />
          <LinkRow
            label="Privacy statement"
            detail="Who gets what, and what each permission is for"
            leaves
            onPress={() => Linking.openURL(`${sourceCode}/blob/main/docs/privacy.md`)}
          />
        </Rows>
      </Section>
      <Section title="Delete everything">
        <Card>
          <Txt quiet>
            All you logged and every setting, from this phone{healthShares && ' and from its Health Connect'}. Files you
            saved elsewhere stay.
          </Txt>
          <Notices>
            {problem !== null && <Txt style={{ color: theme.problem }}>Nothing was deleted. {problem}</Txt>}
          </Notices>
          <Button look="tonal" icon="trash-outline" label="Delete everything" onPress={() => setIsAsking(true)} />
        </Card>
      </Section>
      <Sheet
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title="Delete everything?"
        text="There’s no way back, except from a copy that you saved.">
        <Button
          label="Save a copy first"
          onPress={() => {
            setIsAsking(false);
            openPage('/settings/data');
          }}
        />
        <Button look="tonal" icon="trash-outline" label="Delete it all" onPress={deleteEverything} />
        <Button look="tonal" label="Keep it all" onPress={() => setIsAsking(false)} />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({ wait: { gap: 4, paddingVertical: 12 } });
