import { Section } from '@/components/section';
import { CheckRow, Choice, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { getMeals } from '@/db/meals';
import { allNutrients } from '@/db/nutrients';
import { getNetCarbs, getOnlineLookup, setNetCarbs, setOnlineLookup } from '@/db/profile';
import { openPage } from '@/lib/open-page';
import { pinned } from '@/lib/settings';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

export default function FoodSettings() {
  const save = useSave();
  const { onToday } = useSettings();
  const { meals, net, online, shown } = useQuery(
    ({ db }) => ({
      meals: getMeals(db),
      net: getNetCarbs(db),
      online: getOnlineLookup(db),
      shown: allNutrients(db)
        .filter(({ code }) => pinned(onToday).includes(code))
        .map(({ name }) => name),
    }),
    [onToday],
  );

  return (
    <Page header={<Header back title="Food" />}>
      <LinkRow label="Meals" detail={meals.map(({ name }) => name).join(', ')} onPress={() => openPage('/meals')} />
      <Rule />
      <LinkRow
        label="Nutrients on Today"
        detail={shown.length === 0 ? 'Only calories and macros' : shown.join(', ')}
        onPress={() => openPage('/settings/on-today')}
      />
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
        <Txt quiet>Net carbs leave out fiber. Your target stays the same number either way.</Txt>
      </Section>
      <Rule />
      <Section title="Food that isn’t in the app’s lists">
        <CheckRow
          label="Look it up online"
          detail="The app then asks Open Food Facts, which sees the barcode or the words you typed, and your internet address."
          checked={online}
          onChange={(on) => save(({ db }) => setOnlineLookup(db, on))}
        />
      </Section>
    </Page>
  );
}
