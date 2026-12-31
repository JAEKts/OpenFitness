import { View } from 'react-native';

import { Section } from '@/components/section';
import { CheckRow, Header, Page, Txt } from '@/components/ui';
import { getUnits } from '@/db/profile';
import { changeSettings } from '@/db/settings';
import { gymPlates } from '@/lib/plates';
import { platesOf } from '@/lib/settings';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

/** Which plates there are to load a bar with. */
export default function Plates() {
  const save = useSave();
  const unit = useQuery(({ db }) => getUnits(db).weight, []);
  const have = platesOf(useSettings(), unit);
  const extra = unit === 'lb' ? [100, 55, 1.25] : [50, 0.5];

  function choose(plate: number, on: boolean) {
    const next = [...have.filter((one) => one !== plate), ...(on ? [plate] : [])].sort((a, b) => b - a);
    const isUsual = next.join(',') === gymPlates[unit].join(',');
    save(({ db }) =>
      changeSettings(db, { [unit === 'lb' ? 'platesLb' : 'platesKg']: isUsual ? null : next.join(',') }),
    );
  }

  return (
    <Page header={<Header back title="Your plates" />}>
      <Section title={unit === 'lb' ? 'In pounds' : 'In kilograms'}>
        <Txt quiet>Untick what your gym doesn’t have. The plates under a set and the warm-ups go by these.</Txt>
        <View>
          {[...gymPlates[unit], ...extra]
            .sort((a, b) => b - a)
            .map((plate) => (
              <CheckRow
                key={plate}
                label={`${plate} ${unit}`}
                checked={have.includes(plate)}
                onChange={(on) => choose(plate, on)}
              />
            ))}
        </View>
      </Section>
    </Page>
  );
}
