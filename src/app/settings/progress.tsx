import { PartsList } from '@/components/parts-list';
import { Header, Page, Txt } from '@/components/ui';
import { changeSettings } from '@/db/settings';
import { progressNames, progressParts } from '@/lib/parts';
import { useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

/** What Progress shows, and in what order. */
export default function ProgressSettings() {
  const save = useSave();
  const { progressParts: setting } = useSettings();
  return (
    <Page header={<Header back title="Progress" />}>
      <Txt quiet>Pick what you want to see, and in what order.</Txt>
      <PartsList
        names={progressNames}
        listed={progressParts.listed(setting)}
        shown={progressParts.shown(setting)}
        onChange={(parts) => save(({ db }) => changeSettings(db, { progressParts: progressParts.toSetting(parts) }))}
      />
    </Page>
  );
}
