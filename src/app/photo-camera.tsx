import { useIsFocused } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '@/components/tap';
import { PhotoImage } from '@/components/photo-image';
import { Big, Button, Choice, Header, Icon, IconButton, Page, Txt } from '@/components/ui';
import { addPhoto, getPhotos, nextPose, type Picture } from '@/db/photos';
import { changeSettings } from '@/db/settings';
import { pictureUri } from '@/lib/bytes';
import { today } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { dropFile } from '@/lib/files';
import { goBack } from '@/lib/go-back';
import { allPoses, type Pose, poses } from '@/lib/poses';
import { readPicture } from '@/lib/read-picture';
import { choices } from '@/lib/settings';
import { useQuery, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
import { say } from '@/state/toast';
import { corner, gutter, useTheme, useIsLow } from '@/theme';
import { askForCamera, mayUseCamera } from '../../modules/barcode-camera';
import { type Facing, PhotoCamera, type PhotoCameraHandle } from '../../modules/photo-camera';

type Step =
  | { name: 'aiming' }
  | { name: 'counting'; left: number }
  | { name: 'taking' }
  | { name: 'taken'; picture: Picture }
  | { name: 'problem'; detail: string };

/** Takes a photo of you, with time to get in place, and with the last one over it to stand the same way. */
export default function PhotoCameraPage() {
  useKeepAwake(); // for while you're standing a few steps away
  const save = useSave();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isLow = useIsLow();
  const isInFront = useIsFocused(); // or the camera would stay on behind another page
  const { photoCamera: facing, photoTimer: wait } = useSettings();
  const photos = useQuery((data) => getPhotos(data.photos), []);
  const [pose, setPose] = useState<Pose>(() => nextPose(photos, today()));
  const [step, setStep] = useState<Step>({ name: 'aiming' });
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [showsLast, setShowsLast] = useState(true);
  /** Which camera is on, and whether there's another one. */
  const [on, setOn] = useState<{ facing: Facing; canTurn: boolean } | null>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  /** Goes up to start the camera again. */
  const [attempt, setAttempt] = useState(0);
  const camera = useRef<PhotoCameraHandle>(null);
  const last = photos.find((photo) => photo.pose === pose);
  const isAiming = step.name === 'aiming' || step.name === 'counting';

  useEffect(() => {
    if (PhotoCamera === null) return;
    askForCamera().then(setAllowed);
    // Back from the phone's settings, where it may have been allowed after all.
    const returned = AppState.addEventListener('change', (now) => {
      if (now === 'active') mayUseCamera().then(setAllowed);
    });
    return () => returned.remove();
  }, []);

  async function take() {
    setStep({ name: 'taking' });
    let file: string | null = null;
    try {
      file = await camera.current!.take();
      const picture = await readPicture(file);
      buzz();
      setStep({ name: 'taken', picture });
    } catch (error) {
      setStep({ name: 'problem', detail: (error as Error).message });
    }
    if (file !== null) dropFile(file);
  }

  const onSecond = useEffectEvent((left: number) => {
    if (left === 0) return take();
    setStep({ name: 'counting', left });
    if (left <= 3) buzz(); // the phone may be too far away to read
  });
  useEffect(() => {
    if (step.name !== 'counting') return;
    const timer = setTimeout(() => onSecond(step.left - 1), 1000);
    return () => clearTimeout(timer);
  }, [step]);

  function keep(picture: Picture) {
    save((data) => addPhoto(data.photos, { day: today(), pose }, picture));
    say(`Saved, ${poses[pose].toLowerCase()}`);
    goBack();
  }

  const nextWait = choices.photoTimer[(choices.photoTimer.indexOf(wait) + 1) % choices.photoTimer.length]!;
  // As large as fits, in the shape of the picture that comes out. That's wider than it's high with the phone on its side.
  const shape = isLow ? 4 / 3 : 3 / 4;
  const width = Math.min(room.width, room.height * shape);
  return (
    <Page scroll={false} header={<Header back title="Take a photo" />}>
      <View style={[styles.all, isLow && styles.beside]}>
        <View style={styles.room} onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout)}>
          {PhotoCamera !== null && isInFront && allowed === true && width > 0 && (
            <View style={[styles.frame, { width, height: width / shape }]}>
              <PhotoCamera
                key={attempt}
                ref={camera}
                facing={facing}
                onReady={({ nativeEvent }) => setOn(nativeEvent)}
                onProblem={({ nativeEvent }) => setStep({ name: 'problem', detail: nativeEvent.message })}
                style={StyleSheet.absoluteFill}
              />
              {isAiming && last && showsLast && (
                // The front camera shows you like a mirror, so the last photo has to be like that too.
                <View pointerEvents="none" style={[styles.last, on?.facing === 'front' && styles.mirrored]}>
                  <PhotoImage id={last.id} size="image" style={styles.fill} />
                </View>
              )}
              {step.name === 'counting' && (
                <View pointerEvents="none" style={styles.count}>
                  <Big size={120} maxFontSizeMultiplier={1} accessibilityLiveRegion="assertive" style={styles.number}>
                    {step.left}
                  </Big>
                </View>
              )}
              {step.name === 'taken' && (
                <Image
                  source={{ uri: pictureUri(step.picture.image) }}
                  accessible
                  accessibilityLabel="The photo you just took"
                  style={StyleSheet.absoluteFill}
                />
              )}
              {isAiming && last && (
                <View style={[styles.corner, { backgroundColor: theme.card }]}>
                  <IconButton
                    label={showsLast ? 'Hide the last photo' : 'Show the last photo'}
                    icon={showsLast ? 'layers' : 'layers-outline'}
                    onPress={() => setShowsLast(!showsLast)}
                  />
                </View>
              )}
            </View>
          )}
        </View>

        <View style={[styles.panel, isLow && styles.narrow, { paddingBottom: insets.bottom + 16 }]}>
          {allowed === false ? (
            <>
              <Txt>To take a photo, the app needs the camera.</Txt>
              <Button label="Allow it in the phone’s settings" onPress={() => Linking.openSettings()} />
            </>
          ) : step.name === 'problem' ? (
            <>
              <Txt>The camera didn’t work.</Txt>
              <Txt kind="small" quiet numberOfLines={3}>
                {step.detail}
              </Txt>
              <Button
                look="tonal"
                label="Try again"
                onPress={() => {
                  setAttempt(attempt + 1);
                  setStep({ name: 'aiming' });
                }}
              />
            </>
          ) : step.name === 'taken' ? (
            <>
              <Button label="Save" onPress={() => keep(step.picture)} />
              <Button look="tonal" label="Take it again" onPress={() => setStep({ name: 'aiming' })} />
            </>
          ) : (
            allowed && (
              <>
                <Choice
                  options={allPoses.map((value) => ({ value, label: poses[value] }))}
                  value={pose}
                  onChange={setPose}
                />
                <View style={styles.controls}>
                  <Tap
                    accessibilityRole="button"
                    accessibilityLabel={wait === 0 ? 'No timer' : `Timer, ${wait} seconds`}
                    accessibilityHint={nextWait === 0 ? 'Turns it off' : `Changes it to ${nextWait} seconds`}
                    disabled={!isAiming}
                    onPress={() => save(({ db }) => changeSettings(db, { photoTimer: nextWait }))}
                    style={styles.side}>
                    <Icon name="timer-outline" size={24} color={theme.ink} />
                    <Txt kind="small" maxFontSizeMultiplier={1.4}>
                      {wait === 0 ? 'Off' : `${wait} s`}
                    </Txt>
                  </Tap>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={step.name === 'counting' ? 'Stop' : 'Take the photo'}
                    disabled={on === null || step.name === 'taking'}
                    onPress={() => {
                      if (step.name === 'counting') setStep({ name: 'aiming' });
                      else if (wait > 0) setStep({ name: 'counting', left: wait });
                      else take();
                    }}
                    style={({ pressed }) => [
                      styles.shutter,
                      {
                        borderColor: theme.ink,
                        opacity: on === null || step.name === 'taking' ? 0.35 : pressed ? 0.6 : 1,
                      },
                    ]}>
                    <View
                      style={[
                        { backgroundColor: theme.ink },
                        step.name === 'counting' ? styles.stop : styles.button, // a square, as on any recorder
                      ]}
                    />
                  </Pressable>
                  <View style={styles.side}>
                    {on?.canTurn && (
                      <IconButton
                        label={facing === 'front' ? 'Use the back camera' : 'Use the front camera'}
                        icon="camera-reverse-outline"
                        disabled={!isAiming}
                        onPress={() =>
                          save(({ db }) => changeSettings(db, { photoCamera: facing === 'front' ? 'back' : 'front' }))
                        }
                      />
                    )}
                  </View>
                </View>
              </>
            )
          )}
        </View>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  all: { flex: 1 },
  beside: { flexDirection: 'row' },
  narrow: { width: '48%', justifyContent: 'center' },
  room: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { overflow: 'hidden', borderRadius: corner.box, backgroundColor: '#000000' },
  fill: { width: '100%', height: '100%', aspectRatio: undefined, borderRadius: 0 },
  last: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: 0.35 },
  mirrored: { transform: [{ scaleX: -1 }] },
  count: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  number: { color: '#FFFFFF', textShadowColor: '#000000', textShadowRadius: 12 },
  corner: { position: 'absolute', right: 12, top: 12, borderRadius: corner.button },
  panel: { paddingHorizontal: gutter, paddingTop: 16, gap: 12 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { minWidth: 64, minHeight: 64, alignItems: 'center', justifyContent: 'center' },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  button: { width: 60, height: 60, borderRadius: 30 },
  stop: { width: 28, height: 28, borderRadius: 4 },
});
