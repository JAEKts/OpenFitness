import { Section } from '@/components/section';
import { CheckRow, Choice, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { getMeals } from '@/db/meals';
import { getNetCarbs, getOnlineLookup, setNetCarbs, setOnlineLookup } from '@/db/profile';
import { changeSettings } from '@/db/settings';
import { openPage } from '@/lib/open-page';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

export default function FoodSettings() {
  const save = useSave();
  const { eatenTimes } = useSettings();
  const { meals, net, online } = useQuery(
    ({ db }) => ({
      meals: getMeals(db),
      net: getNetCarbs(db),
      online: getOnlineLookup(db),
    }),
    [],
  );

  return (
    <Page header={<Header back title="Food" />}>
      <LinkRow label="Meals" detail={meals.map(({ name }) => name).join(', ')} onPress={() => openPage('/meals')} />
      <Rule />
      <Section title="Carbs">
        <Choice
          options={[
            { value: 'all', label: 'All carbs' },
            { value: 'net', label: 'Net carbs' },
          ]}
          value={net ? 'net' : 'all'}
          onChange={(next) => save(({ db }) => setNetCarbs(db, next === 'net'))}
        />
        <Txt quiet>Net carbs leave out fiber. Your target stays the same number.</Txt>
      </Section>
      <Rule />
      <Section title="When you ate">
        <CheckRow
          label="Show a time for each food"
          detail="Filled in as you log"
          checked={eatenTimes}
          onChange={(on) => save(({ db }) => changeSettings(db, { eatenTimes: on }))}
        />
      </Section>
      <Rule />
      <Section title="Food that isn’t in the app’s lists">
        <CheckRow
          label="Look it up online"
          detail="Open Food Facts then sees the barcode or the words you typed, and your internet address"
          checked={online}
          onChange={(on) => save(({ db }) => setOnlineLookup(db, on))}
        />
      </Section>
    </Page>
  );
}
