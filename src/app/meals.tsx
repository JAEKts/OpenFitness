import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { Button, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { getMeals, moveMeal, removeMeal, restoreMeal } from '@/db/meals';
import { openPage } from '@/lib/open-page';
import { useQuery, useSave } from '@/state/database';
import { say } from '@/state/toast';

/** The meals a day is divided into: their names, their order, and as many as you like. */
export default function Meals() {
  const save = useSave();
  const meals = useQuery(({ db }) => getMeals(db), []);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const place = meals.findIndex(({ id }) => id === chosenId);
  const chosen = meals[place];
  const close = () => setChosenId(null);

  return (
    <Page header={<Header back title="Meals" />}>
      {meals.map(({ id, name }) => (
        <View key={id}>
          <LinkRow label={name} onPress={() => setChosenId(id)} />
          <Rule />
        </View>
      ))}
      <View style={styles.add}>
        <Button
          look="outlined"
          icon="add"
          label="Add a meal"
          onPress={() => openPage({ pathname: '/name', params: { of: 'new-meal' } })}
        />
      </View>

      <Sheet
        open={chosen !== undefined}
        onClose={close}
        title={chosen?.name ?? ''}
        text={meals.length > 1 ? 'If you delete it, days that already have food in it keep it.' : undefined}>
        <Button
          look="outlined"
          label="Rename"
          onPress={() => {
            if (!chosen) return;
            close();
            openPage({ pathname: '/name', params: { of: 'meal', id: chosen.id } });
          }}
        />
        {meals.length > 1 && (
          <>
            <View style={styles.pair}>
              {(['up', 'down'] as const).map((direction) => (
                <View key={direction} style={styles.half}>
                  <Button
                    look="outlined"
                    icon={direction === 'up' ? 'arrow-up' : 'arrow-down'}
                    label={direction === 'up' ? 'Move up' : 'Move down'}
                    disabled={direction === 'up' ? place === 0 : place === meals.length - 1}
                    onPress={() => chosen && save(({ db }) => moveMeal(db, chosen.id, direction))}
                  />
                </View>
              ))}
            </View>
            <Button
              look="outlined"
              icon="trash-outline"
              label="Delete meal"
              onPress={() => {
                if (!chosen) return;
                close();
                save(({ db }) => removeMeal(db, chosen.id));
                say(`${chosen.name} deleted`, () => save(({ db }) => restoreMeal(db, chosen.id)));
              }}
            />
          </>
        )}
      </Sheet>
      <Txt quiet>Today shows the ones with food in them, in this order.</Txt>
    </Page>
  );
}

const styles = StyleSheet.create({
  add: { paddingVertical: 20 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
});
