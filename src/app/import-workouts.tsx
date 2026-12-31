import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, CheckRow, Choice, Header, Notices, Page, Rule, Txt } from '@/components/ui';
import { importWorkouts, planImport } from '@/db/import';
import { getWeightUnit } from '@/db/profile';
import { dayInText } from '@/lib/dates';
import { pickText } from '@/lib/files';
import { readWorkouts } from '@/lib/read-workouts';
import type { WeightUnit } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { useTheme } from '@/theme';

const plural = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : `${one}s`}`;

/**
 * Brings workouts over from Strong or Hevy: an exported file, or workouts that Strong shared as text. `shared` is what
 * came straight from another app: see shared.tsx.
 */
export default function ImportWorkouts({ shared }: { shared?: string }) {
  const theme = useTheme();
  const save = useSave();
  const [source, setSource] = useState<{ kind: 'file' | 'text'; text: string }>({
    kind: 'text',
    text: shared ?? '',
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [unit, setUnit] = useState<WeightUnit | null>(null);
  /** Templates ticked or unticked by hand. The rest go by how recent they are. */
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const ownUnit = useQuery(({ db }) => getWeightUnit(db), []);

  const read = useMemo(() => {
    try {
      return { ...readWorkouts(source.text, unit ?? ownUnit), error: null };
    } catch (error) {
      return { workouts: [], saysUnit: true, error: (error as Error).message };
    }
  }, [source.text, unit, ownUnit]);
  const { workouts, saysUnit } = read;
  const plan = useQuery(({ db }) => (workouts.length > 0 ? planImport(db, workouts) : null), [workouts]);

  const recent = plan ? Date.parse(plan.lastDay) - 60 * 24 * 3_600_000 : 0;
  const isTicked = ({ name, lastDay, exists }: { name: string; lastDay: string; exists: boolean }) =>
    !exists && (ticks[name] ?? Date.parse(lastDay) >= recent);
  const chosen = plan?.templates.filter(isTicked) ?? [];
  const added = plan?.matches.filter((match) => match.exerciseId === null) ?? [];

  async function chooseFile() {
    setProblem(null);
    try {
      const text = await pickText();
      if (text !== null) setSource({ kind: 'file', text });
    } catch (error) {
      setProblem(`The file couldn’t be opened. ${(error as Error).message}`);
    }
  }

  function confirm() {
    save(({ db }) =>
      importWorkouts(
        db,
        workouts,
        chosen.map(({ name }) => name),
      ),
    );
    router.dismissTo({ pathname: '/workouts', params: { view: 'history' } });
  }

  const trouble =
    problem ?? read.error ?? (source.text.trim() !== '' && workouts.length === 0 ? noWorkouts[source.kind] : null);

  return (
    <Page header={<Header back title="Import workouts" />}>
      <View style={styles.section}>
        <Txt kind="section" heading>
          Everything you’ve logged
        </Txt>
        <Txt quiet>In Strong, go to Settings, then Export Data.</Txt>
        <Txt quiet>In Hevy, go to Settings, Export & Import Data, Export Data, then Export Workouts.</Txt>
        <Txt quiet>Save the file, then choose it here.</Txt>
        <Button look={workouts.length > 0 ? 'outlined' : 'filled'} label="Choose the file" onPress={chooseFile} />
      </View>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section" heading>
          Or a workout at a time from Strong
        </Txt>
        <Txt quiet>Open a workout there, share it and copy the text. You can paste several, one after the other.</Txt>
        <TextInput
          accessibilityLabel="Shared workouts"
          multiline
          value={source.kind === 'text' ? source.text : ''}
          onChangeText={(text) => {
            setProblem(null);
            setSource({ kind: 'text', text });
          }}
          placeholder="Paste here"
          placeholderTextColor={theme.quiet}
          autoCorrect={false}
          style={[styles.paste, { color: theme.ink, backgroundColor: theme.field, borderColor: theme.edge }]}
        />
      </View>
      <Notices>{trouble && <Txt style={{ color: theme.problem }}>{trouble}</Txt>}</Notices>

      {plan && (
        <>
          <Rule />
          <View style={styles.section}>
            <Txt kind="section" heading>
              Found {plural(workouts.length, 'workout')}
            </Txt>
            <Txt>
              {plural(plan.sets, 'set')} of {plural(plan.matches.length, 'exercise')},{' '}
              {plan.firstDay === plan.lastDay
                ? `from ${dayInText(plan.lastDay)}`
                : `from ${dayInText(plan.firstDay)} to ${dayInText(plan.lastDay)}`}
              .
              {plan.known > 0 &&
                ` ${plan.known === 1 ? 'One is' : `${plan.known} are`} already here and won’t be added twice.`}
            </Txt>
            {added.length > 0 && (
              <Txt quiet>
                {added.length === 1 ? 'One exercise isn’t' : `${added.length} exercises aren’t`} in the list yet, so{' '}
                {added.length === 1 ? 'it' : 'they'} will be added: {added.map(({ name }) => name).join(', ')}.
              </Txt>
            )}
            {!saysUnit && (
              <View style={styles.unit}>
                <Txt>This file doesn’t say which unit your weights are in.</Txt>
                <Choice
                  options={[
                    { value: 'kg', label: 'Kilograms' },
                    { value: 'lb', label: 'Pounds' },
                  ]}
                  value={unit ?? ownUnit}
                  onChange={setUnit}
                />
              </View>
            )}
          </View>

          {plan.templates.length > 0 && (
            <View style={styles.templates}>
              <Txt kind="section" heading>
                Make templates
              </Txt>
              <Txt quiet>Each one starts with the weights and reps from the last time you did it.</Txt>
              <View>
                {plan.templates.slice(0, 20).map((template) => (
                  <CheckRow
                    key={template.name}
                    label={template.name}
                    detail={template.exists ? 'You already have this one' : `Last done ${dayInText(template.lastDay)}`}
                    checked={isTicked(template)}
                    disabled={template.exists}
                    onChange={(checked) => setTicks({ ...ticks, [template.name]: checked })}
                  />
                ))}
              </View>
            </View>
          )}
          <Button
            label={
              plan.fresh === 0
                ? chosen.length > 0
                  ? 'Make templates'
                  : 'Nothing new to import'
                : `Import ${plural(plan.fresh, 'workout')}`
            }
            disabled={plan.fresh === 0 && chosen.length === 0}
            onPress={confirm}
          />
        </>
      )}
    </Page>
  );
}

const noWorkouts = {
  file: 'There are no workouts in this file.',
  text: 'No workout found in this text. Paste all of it, from the workout’s name to the last set.',
};

const styles = StyleSheet.create({
  section: { gap: 10, paddingVertical: 20 },
  unit: { gap: 10, paddingTop: 6 },
  paste: {
    minHeight: 110,
    maxHeight: 180,
    padding: 12,
    fontSize: 16,
    lineHeight: 22,
    borderWidth: 1,
    borderRadius: 10,
    textAlignVertical: 'top',
  },
  templates: { gap: 10, paddingBottom: 16 },
});
