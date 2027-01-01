import { Card, Rows } from '@/components/card';
import { Section } from '@/components/section';
import { Choice, Header, LinkRow, Page, SwitchRow, Txt } from '@/components/ui';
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
      <Rows>
        <LinkRow label="Meals" detail={meals.map(({ name }) => name).join(', ')} onPress={() => openPage('/meals')} />
        <SwitchRow
          label="Show when you ate each food"
          detail="Filled in as you log"
          checked={eatenTimes}
          onChange={(on) => save(({ db }) => changeSettings(db, { eatenTimes: on }))}
        />
      </Rows>
      <Section title="Carbs">
        <Card>
          <Choice
            options={[
              { value: 'all', label: 'All carbs' },
              { value: 'net', label: 'Net carbs' },
            ]}
            value={net ? 'net' : 'all'}
            onChange={(next) => save(({ db }) => setNetCarbs(db, next === 'net'))}
          />
          <Txt kind="small" quiet>
            Net carbs leave out fiber. Your target stays the same number.
          </Txt>
        </Card>
      </Section>
      <Section title="Food that isn’t in the app’s lists">
        <Rows>
          <SwitchRow
            label="Look it up online"
            detail="Open Food Facts then sees the barcode or the words you typed, and your internet address"
            checked={online}
            onChange={(on) => save(({ db }) => setOnlineLookup(db, on))}
          />
        </Rows>
      </Section>
    </Page>
  );
}
