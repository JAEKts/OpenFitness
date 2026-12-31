import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { PickDay } from '@/components/pick-day';
import { TextBox } from '@/components/text-box';
import { Button, CheckRow, Choice, Header, LinkRow, Notices, Page, Rule, Txt } from '@/components/ui';
import { countLogged } from '@/db/export';
import { type FileKind, makeFile } from '@/db/export-file';
import { firstDay } from '@/db/progress';
import { isTypable } from '@/lib/bytes';
import { type Day, dayLabel, shortDate, startOfLast, today } from '@/lib/dates';
import { saveFile } from '@/lib/files';
import { showNumber } from '@/lib/numbers';
import { withAnd } from '@/lib/text';
import { useQuery } from '@/state/database';
import { say } from '@/state/toast';
import { useTheme } from '@/theme';

const uses = [
  {
    value: 'pdf',
    label: 'A doctor, dietitian or coach',
    detail: 'Two pages as a PDF: your weight, food, burn and training',
  },
  { value: 'csv', label: 'A spreadsheet or an AI', detail: 'Everything you logged, as CSV files' },
  {
    value: 'workouts',
    label: 'Another workout app',
    detail: 'Your sets, laid out like a file from Strong. Hevy and other apps import those.',
  },
  { value: 'fhir', label: 'Health records', detail: 'FHIR, the standard that clinics and their software use' },
] as const;

const periods = [
  { value: 'month', label: '4 weeks', days: 28 },
  { value: 'quarter', label: '3 months', days: 91 },
  { value: 'year', label: 'A year', days: 365 },
  { value: 'all', label: 'Everything', days: Infinity },
  { value: 'own', label: 'Pick the days', days: 0 },
] as const;

/** Under this many letters, a password can be found by trying them all. */
const safeLength = 12;

/** Makes a file for someone else, or for another program, from what was logged in a period. */
export default function Export() {
  const theme = useTheme();
  const [use, setUse] = useState<(typeof uses)[number]['value']>('pdf');
  const [format, setFormat] = useState<'json' | 'phr'>('json');
  const [period, setPeriod] = useState<(typeof periods)[number]['value']>('quarter');
  const [own, setOwn] = useState<{ from: Day; to: Day } | null>(null);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const kind: FileKind = use === 'fhir' ? format : use;
  const first = useQuery(({ db }) => firstDay(db), []);
  const { days } = periods.find(({ value }) => value === period)!;
  const { from, to } = own ?? { from: startOfLast(days, today(), first), to: today() };
  const { db, found } = useQuery(({ db }) => ({ db, found: countLogged(db, from, to) }), [from, to]);
  const { weighIns, foodDays, workouts } = found;
  const canLock = kind !== 'workouts';
  const isEmpty = kind === 'workouts' ? workouts === 0 : weighIns + foodDays + workouts === 0;
  const isBad = canLock && !isTypable(password);

  function choosePeriod(next: typeof period) {
    setPeriod(next);
    setOwn(next === 'own' ? { from, to } : null);
  }

  async function save() {
    setProblem(null);
    setBusy(true);
    await new Promise((resolve) => setTimeout(resolve, 50)); // or the button would only say so afterwards
    try {
      const options = { kind, from, to, name: use === 'csv' ? '' : name.trim(), password: canLock ? password : '' };
      const file = makeFile(db, options, new Date());
      if (await saveFile(file.name, file.type, file.data)) say(`Saved ${file.name}.`);
    } catch (error) {
      setProblem((error as Error).message);
    }
    setBusy(false);
  }

  const counted = [
    [weighIns, weighIns === 1 ? 'weigh-in' : 'weigh-ins'],
    [foodDays, foodDays === 1 ? 'day of food' : 'days of food'],
    [workouts, workouts === 1 ? 'workout' : 'workouts'],
  ].flatMap(([n, words]) => (n ? `${showNumber(Number(n))} ${words}` : []));

  return (
    <Page header={<Header back title="Export" />}>
      <View style={styles.section} accessibilityRole="radiogroup">
        <Txt kind="section" heading>
          Who or what is it for?
        </Txt>
        <View>
          {uses.map(({ value, label, detail }) => (
            <CheckRow
              key={value}
              oneOf
              label={label}
              detail={detail}
              checked={use === value}
              onChange={() => setUse(value)}
            />
          ))}
        </View>
        {use === 'fhir' && (
          <>
            <Choice
              options={[
                { value: 'json', label: 'JSON file' },
                { value: 'phr', label: '.phr file' },
              ]}
              value={format}
              onChange={setFormat}
            />
            <Txt quiet>
              {format === 'json'
                ? 'The one that most software for health records reads.'
                : 'From a new standard for records that people keep themselves. Few programs read it yet.'}
            </Txt>
          </>
        )}
      </View>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section" heading>
          Which days?
        </Txt>
        <Choice
          options={periods.map(({ value, label }) => ({ value, label }))}
          value={period}
          onChange={choosePeriod}
        />
        {own && (
          <View>
            <LinkRow label="From" detail={dayLabel(from)} onPress={() => setPicking('from')} />
            <Rule />
            <LinkRow label="To" detail={dayLabel(to)} onPress={() => setPicking('to')} />
          </View>
        )}
        <Txt quiet>
          {counted.length === 0
            ? `Nothing was logged from ${shortDate(from)} to ${shortDate(to)}.`
            : `${shortDate(from)} to ${shortDate(to)}: ${withAnd(counted.join(', '))}.`}
        </Txt>
      </View>
      {use !== 'csv' && use !== 'workouts' && (
        <>
          <Rule />
          <View style={styles.section}>
            <Txt kind="section" heading>
              Your name, if you want it on there
            </Txt>
            <TextBox label="Your name" value={name} onChange={setName} autoComplete="name" maxLength={80} />
            <Txt quiet>It only goes in the file. The app doesn’t keep it.</Txt>
          </View>
        </>
      )}
      {canLock && (
        <>
          <Rule />
          <View style={styles.section}>
            <Txt kind="section" heading>
              A password, if you want one
            </Txt>
            <TextBox
              label="Password"
              value={password}
              onChange={setPassword}
              // It stays readable, because nobody can get a file back that was locked with a typing mistake.
              keyboardType={Platform.OS === 'android' ? 'visible-password' : 'ascii-capable'}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              autoComplete="off"
              maxLength={127}
            />
            <Txt quiet>
              {password === ''
                ? 'Without one, anyone who gets the file can read it.'
                : `${lockedText[kind]} Without the password, nobody can open it, and the app doesn’t keep it.`}
            </Txt>
            <Notices>
              {isBad ? (
                <Txt style={{ color: theme.problem }}>
                  Use only letters, digits and signs without accents. Other ones can come out differently on a computer.
                </Txt>
              ) : (
                password !== '' &&
                password.length < safeLength && (
                  <Txt>A short password can be guessed. Four random words are easy to type and hard to guess.</Txt>
                )
              )}
            </Notices>
          </View>
        </>
      )}
      <View style={styles.save}>
        <Notices>{problem && <Txt style={{ color: theme.problem }}>{problem}</Txt>}</Notices>
        <Button
          label={isBusy ? 'Making the file…' : 'Save the file'}
          disabled={isBusy || isEmpty || isBad}
          onPress={save}
        />
      </View>
      <PickDay
        open={picking !== null}
        onClose={() => setPicking(null)}
        title={picking === 'from' ? 'From which day?' : 'Up to which day?'}
        day={picking === 'from' ? from : to}
        canChoose={(day) => (picking === 'from' ? day <= to : day >= from)}
        onChoose={(day) => {
          if (picking) setOwn({ from, to, [picking]: day });
          setPicking(null);
        }}
      />
    </Page>
  );
}

/** What someone gets with a password. They're all locked with AES-256. */
const lockedText: Record<FileKind, string> = {
  pdf: 'Any PDF reader asks for it.',
  csv: 'You get a zip file that programs such as 7-Zip open.',
  json: 'You get a zip file that programs such as 7-Zip open.',
  phr: 'You get a .sphr file, which is a zip file with the .phr in it.',
  workouts: '',
};

const styles = StyleSheet.create({
  section: { gap: 10, paddingVertical: 20 },
  save: { gap: 10, paddingTop: 4 },
});
