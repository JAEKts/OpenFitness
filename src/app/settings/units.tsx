import { Section } from '@/components/section';
import { Choice, Header, Page, Rule, Txt } from '@/components/ui';
import { getUnits, setWeightUnit } from '@/db/profile';
import { changeSettings } from '@/db/settings';
import { phonesFirstWeekday, weekdayName } from '@/lib/weekdays';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

export default function UnitSettings() {
  const save = useSave();
  const units = useQuery(({ db }) => getUnits(db), []);
  const { weekStart } = useSettings();

  return (
    <Page header={<Header back title="Units" />}>
      <Section title="Weight">
        <Choice
          options={[
            { value: 'lb', label: 'Pounds' },
            { value: 'kg', label: 'Kilograms' },
          ]}
          value={units.weight}
          onChange={(next) => save(({ db }) => setWeightUnit(db, next))}
        />
        <Txt quiet>Numbers you’ve already logged keep the unit you typed them in.</Txt>
      </Section>
      <Rule />
      <Section title="Distance">
        <Choice
          options={[
            { value: 'mi', label: 'Miles' },
            { value: 'km', label: 'Kilometers' },
          ]}
          value={units.distance}
          onChange={(next) => save(({ db }) => changeSettings(db, { distance: next }))}
        />
      </Section>
      <Rule />
      <Section title="Height">
        <Choice
          options={[
            { value: 'ft', label: 'Feet and inches' },
            { value: 'cm', label: 'Centimeters' },
          ]}
          value={units.height}
          onChange={(next) => save(({ db }) => changeSettings(db, { height: next }))}
        />
      </Section>
      <Rule />
      <Section title="A week starts on">
        <Choice
          options={[
            { value: 'phone', label: `${weekdayName(phonesFirstWeekday, 'long')}, like the phone` },
            ...[0, 1, 6]
              .filter((weekday) => weekday !== phonesFirstWeekday || weekStart === weekday)
              .map((weekday) => ({ value: String(weekday), label: weekdayName(weekday, 'long') })),
          ]}
          value={weekStart === null ? 'phone' : String(weekStart)}
          onChange={(next) =>
            save(({ db }) => changeSettings(db, { weekStart: next === 'phone' ? null : (Number(next) as 0 | 1 | 6) }))
          }
        />
      </Section>
    </Page>
  );
}
