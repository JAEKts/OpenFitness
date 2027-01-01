import { Rows } from '@/components/card';
import { Section } from '@/components/section';
import { CheckRow, Header, Page, Txt } from '@/components/ui';
import { allNutrients } from '@/db/nutrients';
import { changeSettings } from '@/db/settings';
import { nutrientParts } from '@/lib/nutrient-names';
import { pinned } from '@/lib/settings';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

/** Calories, protein, carbs and fat, which are on Today anyway. */
const always = [208, 203, 205, 204];

/** Picks which nutrients are on Today, next to the calories and macros. */
export default function OnToday() {
  const save = useSave();
  const all = useQuery(({ db }) => allNutrients(db), []);
  const chosen = pinned(useSettings().onToday);

  function choose(code: number, on: boolean) {
    const others = chosen.filter((one) => one !== code);
    save(({ db }) => changeSettings(db, { onToday: (on ? [...others, code] : others).join(',') || null }));
  }

  return (
    <Page header={<Header back title="Nutrients on Today" />}>
      <Txt quiet>Under your calories and macros. All the others are one tap away.</Txt>
      {nutrientParts.map(({ title, codes }) => (
        <Section key={title} title={title}>
          <Rows>
            {codes
              .filter((code) => !always.includes(code))
              .map((code) => (
                <CheckRow
                  key={code}
                  label={all.find((one) => one.code === code)!.name}
                  checked={chosen.includes(code)}
                  onChange={(on) => choose(code, on)}
                />
              ))}
          </Rows>
        </Section>
      ))}
    </Page>
  );
}
