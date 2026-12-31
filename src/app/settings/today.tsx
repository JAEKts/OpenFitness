import { homeWidget } from '../../../modules/home-widget';
import { PartsList } from '@/components/parts-list';
import { Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { allNutrients } from '@/db/nutrients';
import { changeSettings } from '@/db/settings';
import { openPage } from '@/lib/open-page';
import { pinned } from '@/lib/settings';
import { todayNames, todayParts } from '@/lib/parts';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

/** What Today shows of what you logged, and in what order. */
export default function TodaySettings() {
  const save = useSave();
  const { todayParts: setting, onToday } = useSettings();
  const nutrients = useQuery(
    ({ db }) =>
      allNutrients(db)
        .filter(({ code }) => pinned(onToday).includes(code))
        .map(({ name }) => name),
    [onToday],
  );
  const shown = todayParts.shown(setting);

  return (
    <Page header={<Header back title="Today" />}>
      <Txt quiet>
        What’s left of your calories and macros is always at the top. Below that comes what you logged. Pick what you
        want to see of it, and in what order.
      </Txt>
      <PartsList
        names={todayNames}
        listed={todayParts.listed(setting)}
        shown={shown}
        detail={{ nutrients: 'The ones you pick below' }}
        onChange={(parts) => save(({ db }) => changeSettings(db, { todayParts: todayParts.toSetting(parts) }))}
      />
      <Rule />
      <LinkRow
        label="Nutrients"
        detail={nutrients.length === 0 ? 'Only calories and macros' : nutrients.join(', ')}
        onPress={() => openPage('/settings/on-today')}
      />
      {shown.includes('water') && (
        <>
          <Rule />
          <LinkRow label="Water" detail="Your goal, and how much a glass is" onPress={() => openPage('/water')} />
        </>
      )}
      {homeWidget?.canPin() && (
        <>
          <Rule />
          <LinkRow
            label="Put it on your home screen"
            detail="A widget with what’s left of today’s calories and macros"
            onPress={() => homeWidget?.pin()}
          />
        </>
      )}
    </Page>
  );
}
