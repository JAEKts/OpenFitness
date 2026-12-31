import { View } from 'react-native';

import { NutrientRow } from '@/components/nutrient-row';
import { LinkRow, Rule } from '@/components/ui';
import { allNutrients, dayNeeds, nutrientsOn } from '@/db/nutrients';
import type { Day } from '@/lib/dates';
import { placeOf } from '@/lib/nutrient-names';
import { openPage } from '@/lib/open-page';
import { pinned } from '@/lib/settings';
import { useQuery } from '@/state/database';
import { useSettings } from '@/state/settings';

/** The nutrients that someone wants to see on Today, and the way to all of them. */
export function TodaysNutrients({ day }: { day: Day }) {
  const { onToday } = useSettings();
  const codes = pinned(onToday).sort((a, b) => placeOf(a) - placeOf(b));
  const { shown, totals, needs } = useQuery(
    ({ db }) => {
      if (codes.length === 0) return { shown: [], totals: null, needs: null };
      const all = allNutrients(db);
      return {
        shown: codes.flatMap((code) => all.find((one) => one.code === code) ?? []),
        totals: nutrientsOn(db, [day]),
        needs: dayNeeds(db, day),
      };
    },
    [day, onToday],
  );

  return (
    <>
      {shown.length > 0 && (
        <View>
          {shown.map((nutrient) => (
            <NutrientRow
              key={nutrient.code}
              nutrient={nutrient}
              total={totals?.get(nutrient.code)}
              need={needs?.get(nutrient.code)}
              onPress={() => openPage({ pathname: '/nutrient/[code]', params: { code: String(nutrient.code), day } })}
            />
          ))}
        </View>
      )}
      <LinkRow label="All nutrients" onPress={() => openPage({ pathname: '/nutrients', params: { day } })} />
      <Rule />
    </>
  );
}
