import { Card } from '@/components/card';
import { Section } from '@/components/section';
import { Choice, Header, Page, Txt } from '@/components/ui';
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
        <Card>
          <Choice
            options={[
              { value: 'lb', label: 'Pounds' },
              { value: 'kg', label: 'Kilograms' },
            ]}
            value={units.weight}
            onChange={(next) => save(({ db }) => setWeightUnit(db, next))}
          />
          <Txt kind="small" quiet>
            Numbers you’ve already logged keep the unit you typed them in.
          </Txt>
        </Card>
      </Section>
      <Section title="Distance">
        <Card>
          <Choice
            options={[
              { value: 'mi', label: 'Miles' },
              { value: 'km', label: 'Kilometers' },
            ]}
            value={units.distance}
            onChange={(next) => save(({ db }) => changeSettings(db, { distance: next }))}
          />
        </Card>
      </Section>
      <Section title="Height">
        <Card>
          <Choice
            options={[
              { value: 'ft', label: 'Feet and inches' },
              { value: 'cm', label: 'Centimeters' },
            ]}
            value={units.height}
            onChange={(next) => save(({ db }) => changeSettings(db, { height: next }))}
          />
        </Card>
      </Section>
      <Section title="A week starts on">
        <Card>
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
        </Card>
      </Section>
    </Page>
  );
}
