import { PartsList } from '@/components/parts-list';
import { Header, Page, Txt } from '@/components/ui';
import { changeSettings } from '@/db/settings';
import { chartNames, progressCharts } from '@/lib/parts';
import { useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

/** The charts on Progress, and their order. */
export default function ProgressSettings() {
  const save = useSave();
  const { progressCharts: setting } = useSettings();
  return (
    <Page header={<Header back title="Progress" />}>
      <Txt quiet>Pick the charts you want to see, and in what order.</Txt>
      <PartsList
        names={chartNames}
        listed={progressCharts.listed(setting)}
        shown={progressCharts.shown(setting)}
        onChange={(charts) =>
          save(({ db }) => changeSettings(db, { progressCharts: progressCharts.toSetting(charts) }))
        }
      />
    </Page>
  );
}
