import { Platform } from 'react-native';

import { Section } from '@/components/section';
import { Button, Choice, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { YourData } from '@/components/your-data';
import { changeSettings } from '@/db/settings';
import { dayInText } from '@/lib/dates';
import { pickFolder } from '@/lib/files';
import { openPage } from '@/lib/open-page';
import { folderName, type Settings } from '@/lib/settings';
import { kept, saveOwnCopy, useCopyProblem } from '@/state/copies';
import { useDatabases, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme';

export default function DataSettings() {
  return (
    <Page header={<Header back title="Your data" />}>
      <YourData />
      <Rule />
      {Platform.OS === 'android' && (
        <>
          <OwnCopies />
          <Rule />
        </>
      )}
      <LinkRow
        label="Export"
        detail="For a doctor, a spreadsheet, another app or health records"
        onPress={() => openPage('/export')}
      />
      <Rule />
      <LinkRow label="Import from Strong or Hevy" onPress={() => openPage('/import-workouts')} />
      <Rule />
      <LinkRow
        label="Import from Cronometer"
        detail="Your food, weight and measurements"
        onPress={() => openPage('/import-food')}
      />
      <Rule />
      <LinkRow
        label="Import measurements"
        detail="From Hevy, or any list with a date and a number"
        onPress={() => openPage('/import-measurements')}
      />
    </Page>
  );
}

/** Copies that the app saves by itself, for anyone who'd forget to. */
function OwnCopies() {
  const theme = useTheme();
  const data = useDatabases();
  const save = useSave();
  const { copies, copyFolder, lastCopy } = useSettings();
  const problem = useCopyProblem();

  async function start(changes: Partial<Settings>) {
    save(({ db }) => changeSettings(db, changes));
    await saveOwnCopy(data, save); // right away, so you see that it works
  }

  async function choose(next: Settings['copies']) {
    if (next === 'off' || copyFolder !== null) return save(({ db }) => changeSettings(db, { copies: next }));
    const folder = await pickFolder();
    if (folder !== null) await start({ copies: next, copyFolder: folder });
  }

  async function changeFolder() {
    const folder = await pickFolder();
    if (folder !== null) await start({ copyFolder: folder });
  }

  return (
    <Section title="Copies that save themselves">
      <Choice
        options={[
          { value: 'off', label: 'Off' },
          { value: 'day', label: 'Every day' },
          { value: 'week', label: 'Every week' },
        ]}
        value={copies}
        onChange={choose}
      />
      <Txt quiet>
        {copies === 'off'
          ? 'You pick a folder once. One that your phone sends to your computer or your cloud also survives the phone.'
          : `The app saves one when you open it, and keeps the latest ${kept}. They have no password.`}
      </Txt>
      {copies !== 'off' && copyFolder !== null && (
        <>
          <LinkRow label="Folder" detail={folderName(copyFolder) ?? 'In another app'} onPress={changeFolder} />
          {problem !== null ? (
            <Txt style={{ color: theme.problem }}>
              The latest one couldn’t be saved. Pick the folder again. The phone says: {problem}
            </Txt>
          ) : (
            lastCopy !== null && <Txt>The last one was saved {dayInText(lastCopy)}.</Txt>
          )}
          <Button look="outlined" label="Save one now" onPress={() => saveOwnCopy(data, save)} />
        </>
      )}
    </Section>
  );
}
