import { useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance, View } from 'react-native';

import { Rows } from '@/components/card';
import { Tap } from '@/components/tap';
import { ActionBar } from '@/components/action-bar';
import { MeasureBox } from '@/components/measure-box';
import { PickDay } from '@/components/pick-day';
import { Sheet } from '@/components/sheet';
import { Button, CheckRow, Header, LinkRow, Notices, Page, Txt } from '@/components/ui';
import { latestMeasurements, ownMeasures, saveMeasurement } from '@/db/measurements';
import { getPhotos } from '@/db/photos';
import { getUnits } from '@/db/profile';
import { changeSettings } from '@/db/settings';
import { type Day, dayInText, dayLabel, today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { allMeasurables, chosenMeasures, isLikely, lengthUnit, type Measurable, showMeasure } from '@/lib/measures';
import { openPage } from '@/lib/open-page';
import { withAnd } from '@/lib/text';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
import { say } from '@/state/toast';

type Typed = { value: number | null; second: number | null };
const nothing: Typed = { value: null, second: null };

/** Everything about your body besides its weight: the latest numbers, and a box beside each for a new one. */
export default function Measurements() {
  const save = useSave();
  const settings = useSettings();
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  const [day, setDay] = useState<Day>(today());
  const [asking, setAsking] = useState<'kinds' | 'day' | null>(null);
  const [odd, setOdd] = useState<string[]>([]);
  /** The width of the longest unit, which all of them get. */
  const [unitRoom, setUnitRoom] = useState(0);
  const { latest, own, units, photos } = useQuery(
    ({ db, photos: all }) => ({
      latest: latestMeasurements(db),
      own: ownMeasures(db),
      units: getUnits(db),
      photos: getPhotos(all),
    }),
    [],
  );
  const length = lengthUnit(units.weight, units.height);
  const all = allMeasurables(own, length);
  const measured = latest.map(({ kind }) => kind);
  const shown = chosenMeasures(settings.measures, measured, all);
  /** The first box of each measurement. */
  const boxes = useRef(new Map<string, TextInputInstance>());
  const isFilled = ({ kind, isPressure }: Measurable) => {
    const { value, second } = typed[kind] ?? nothing;
    return value !== null && (!isPressure || second !== null);
  };
  const filled = shown.filter(isFilled);

  function choose(kind: string, on: boolean) {
    const next = all.filter((one) => (one.kind === kind ? on : shown.some((other) => other.kind === one.kind)));
    save(({ db }) => changeSettings(db, { measures: next.map((one) => one.kind).join() }));
  }

  function confirm() {
    const taken = filled.map(({ kind, name, unit }) => {
      const { value, second } = typed[kind]!;
      return { name, kind, value: value!, second, unit };
    });
    const strange = taken.filter((one) => !isLikely(one)).map(({ name }) => name.toLowerCase());
    setOdd(strange);
    if (strange.length > 0) return;
    save(({ db }) => taken.forEach((one) => saveMeasurement(db, day, one)));
    say(taken.length === 1 ? `Saved ${showMeasure(taken[0]!, length)}` : `Saved ${taken.length} measurements`);
    goBack();
  }

  return (
    <Page
      header={<Header back title="Measurements" />}
      footer={
        filled.length > 0 && (
          <ActionBar>
            <Notices>
              {odd.length > 0 && <Txt>That doesn’t look right. Check your {withAnd(odd.join(', '))}.</Txt>}
            </Notices>
            <Button
              label={filled.length === 1 ? 'Save 1 measurement' : `Save ${filled.length} measurements`}
              onPress={confirm}
            />
          </ActionBar>
        )
      }>
      <Button look="plain" icon="calendar-outline" label={dayLabel(day)} onPress={() => setAsking('day')} />
      <Rows>
        {shown.map((one, i) => {
          const { kind, name } = one;
          const last = latest.find((other) => other.kind === kind);
          const next = shown[i + 1];
          return (
            <View key={kind} style={[styles.line, one.isPressure && styles.stacked]}>
              <Tap
                accessibilityRole="button"
                accessibilityHint="Shows how it went over time"
                onPress={() => openPage({ pathname: '/measure', params: { kind } })}
                style={styles.name}>
                <Txt kind="strong">{name}</Txt>
                <Txt kind="small" quiet>
                  {last ? `${showMeasure(last, length)}, ${dayInText(last.day)}` : 'Not measured yet'}
                </Txt>
              </Tap>
              <MeasureBox
                ref={(box) => {
                  if (box) boxes.current.set(kind, box);
                  else boxes.current.delete(kind);
                }}
                onNext={next && (() => boxes.current.get(next.kind)?.focus())}
                measure={one}
                {...(typed[kind] ?? nothing)}
                {...(!one.isPressure && {
                  unitRoom,
                  onUnit: (width: number) => setUnitRoom((room) => Math.max(room, width)),
                })}
                onChange={(next) => {
                  setTyped({ ...typed, [kind]: next });
                  setOdd([]);
                }}
              />
            </View>
          );
        })}
      </Rows>
      <Button look="tonal" label="Choose what to measure" onPress={() => setAsking('kinds')} />
      <Rows>
        <LinkRow
          label="Photos"
          detail={
            photos.length === 0
              ? 'Take one now and then, and put them side by side'
              : `The last from ${dayInText(photos[0]!.day)}`
          }
          onPress={() => openPage('/photos')}
        />
      </Rows>
      <Sheet open={asking === 'kinds'} onClose={() => setAsking(null)} title="What to measure">
        <Button
          look="tonal"
          icon="add"
          label="Something of your own"
          onPress={() => {
            setAsking(null);
            openPage('/measure-kind');
          }}
        />
        <View>
          {all.map(({ kind, name }) => (
            <CheckRow
              key={kind}
              label={name}
              // What has been measured stays in the list, so nothing gets lost.
              detail={measured.includes(kind) ? 'Has measurements' : undefined}
              checked={shown.some((one) => one.kind === kind)}
              onChange={(on) => choose(kind, on)}
            />
          ))}
        </View>
      </Sheet>
      <PickDay
        open={asking === 'day'}
        onClose={() => setAsking(null)}
        day={day}
        onChoose={(next) => {
          setDay(next);
          setAsking(null);
        }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', columnGap: 16, paddingVertical: 8 },
  // A blood pressure has two boxes, which leave no room for its name beside them.
  stacked: { flexDirection: 'column', alignItems: 'stretch', rowGap: 8 },
  name: { flexGrow: 1, flexShrink: 1, minHeight: 48, justifyContent: 'center' },
});
