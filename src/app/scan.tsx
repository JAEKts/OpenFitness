import { router, useLocalSearchParams, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TextBox } from '@/components/text-box';
import { Button, Header, IconButton, Page, Txt } from '@/components/ui';
import { readBarcode, showBarcode } from '@/lib/barcode';
import { buzz } from '@/lib/feedback';
import { openProducts } from '@/state/database';
import { type ScanResult, useFindBarcode } from '@/state/products';
import { between, corner, gutter, useTheme, useIsLow } from '@/theme';
import { askForCamera, BarcodeCamera, mayUseCamera } from '../../modules/barcode-camera';

type Missing = Exclude<ScanResult, { found: 'yes' }>;
type State =
  | { step: 'looking' }
  | { step: 'finding'; barcode: string; online: boolean }
  | { step: 'missing'; barcode: string; result: Missing }
  | { step: 'problem'; text: string; detail: string };

/** What to say when a barcode leads nowhere. */
function whyMissing(barcode: string, result: Missing): string {
  const notBuiltIn = `The built-in list doesn’t have ${showBarcode(barcode)}`;
  switch (result.found) {
    case 'no':
      return `${notBuiltIn}, and neither does Open Food Facts.`;
    case 'incomplete':
      return `Open Food Facts has ${result.name || showBarcode(barcode)}, but its calories are missing or can’t be right.`;
    case 'unknown':
      return result.offline
        ? `${notBuiltIn}, and there’s no connection to look it up online.`
        : `${notBuiltIn}, and Open Food Facts isn’t answering right now.`;
    case 'not offline':
      return `${notBuiltIn}. Looking food up online is switched off in Settings.`;
    case 'store-made':
      return 'The store made this number itself, with the weight or price in it. It’s different on every pack, so scanning can’t find this food.';
  }
}

/** Finds a food by its barcode, with the camera or typed in. */
export default function Scan() {
  const { recipe } = useLocalSearchParams<{ recipe?: string }>();
  const into = recipe === undefined ? {} : { recipe };
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isLow = useIsLow();
  const isInFront = useIsFocused();
  const find = useFindBarcode();
  const [state, setState] = useState<State>({ step: 'looking' });
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [typing, setTyping] = useState(BarcodeCamera === null);
  const [text, setText] = useState('');
  const [torch, setTorch] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  /** Goes up to start the camera again. */
  const [attempt, setAttempt] = useState(0);
  /** Whether a barcode is being looked up, and whether the page is still open when that's done. */
  const busy = useRef(false);
  const isOpen = useRef(true);
  /** The one that wasn't found is often still in view, so it's left alone for a moment. */
  const missed = useRef({ barcode: '', until: 0 });

  useEffect(() => {
    openProducts().catch(() => {}); // it's big, so it gets ready while you're still aiming
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  useEffect(() => {
    if (BarcodeCamera === null || typing) return;
    askForCamera().then(setAllowed);
    // Back from the phone's settings, where it may have been allowed after all.
    const returned = AppState.addEventListener('change', (now) => {
      if (now === 'active') mayUseCamera().then(setAllowed);
    });
    return () => returned.remove();
  }, [typing]);

  async function look(barcode: string) {
    if (busy.current) return;
    busy.current = true;
    buzz();
    setState({ step: 'finding', barcode, online: false });
    try {
      const result = await find(barcode, () => setState({ step: 'finding', barcode, online: true }));
      if (!isOpen.current) return;
      if (result.found === 'yes') router.replace({ pathname: '/amount', params: { food: result.id, ...into } });
      else setState({ step: 'missing', barcode, result });
    } catch (error) {
      setState({ step: 'problem', text: 'The list of products couldn’t be opened.', detail: (error as Error).message });
    } finally {
      busy.current = false;
    }
  }

  const typed = readBarcode(text);

  function typeInLabel(barcode: string, result: Missing) {
    const known =
      result.found === 'incomplete'
        ? { barcode, name: result.name, brand: result.brand ?? '' }
        : result.found === 'store-made'
          ? {}
          : { barcode };
    router.replace({ pathname: '/food-form', params: { ...known, ...into } });
  }

  const typeInstead = (
    <Button
      look="plain"
      icon="keypad-outline"
      label="Type the number"
      onPress={() => {
        setTyping(true);
        setState({ step: 'looking' });
      }}
    />
  );
  // Behind another page, the camera would stay on.
  const hasPicture = isInFront && !typing && BarcodeCamera !== null && allowed === true;
  return (
    <Page scroll={false} header={<Header back title={typing ? 'Type a barcode' : 'Scan a barcode'} />}>
      <View style={[styles.all, isLow && hasPicture && styles.beside]}>
        {hasPicture && BarcodeCamera !== null && (
          <View style={styles.camera}>
            <BarcodeCamera
              key={attempt}
              style={StyleSheet.absoluteFill}
              torch={torch}
              paused={state.step !== 'looking'}
              onReady={({ nativeEvent }) => setHasTorch(nativeEvent.hasTorch)}
              onScan={({ nativeEvent }) => {
                const barcode = readBarcode(nativeEvent.text);
                const isMissed = barcode === missed.current.barcode && Date.now() < missed.current.until;
                if (barcode !== null && !isMissed) look(barcode);
              }}
              onProblem={({ nativeEvent }) =>
                setState({ step: 'problem', text: 'The camera didn’t start.', detail: nativeEvent.message })
              }
            />
            <View style={styles.frame} pointerEvents="none" />
            {hasTorch && (
              <View style={[styles.torch, { backgroundColor: theme.card }]}>
                <IconButton
                  label={torch ? 'Turn the light off' : 'Turn the light on'}
                  icon={torch ? 'flashlight' : 'flashlight-outline'}
                  onPress={() => setTorch(!torch)}
                />
              </View>
            )}
          </View>
        )}

        {/* What a scan turned up is said out loud, but not every digit you type. */}
        <View
          style={[styles.panel, isLow && hasPicture && styles.narrow, { paddingBottom: insets.bottom + 20 }]}
          collapsable={false}
          accessibilityLiveRegion={state.step === 'looking' && typing ? 'none' : 'polite'}>
          {state.step === 'finding' && (
            <>
              <Txt kind="strong">{showBarcode(state.barcode)}</Txt>
              <Txt quiet>{state.online ? 'Looking it up on Open Food Facts…' : 'Looking it up…'}</Txt>
            </>
          )}

          {state.step === 'missing' && (
            <>
              <Txt>{whyMissing(state.barcode, state.result)}</Txt>
              <Button label="Type in its label" onPress={() => typeInLabel(state.barcode, state.result)} />
              {state.result.found === 'unknown' && (
                <Button look="tonal" label="Try again" onPress={() => look(state.barcode)} />
              )}
              <Button
                look="tonal"
                label={typing ? 'Type another number' : 'Scan again'}
                onPress={() => {
                  missed.current = { barcode: state.barcode, until: Date.now() + 3000 };
                  setText('');
                  setState({ step: 'looking' });
                }}
              />
            </>
          )}

          {state.step === 'problem' && (
            <>
              <Txt>{state.text}</Txt>
              <Txt kind="small" quiet numberOfLines={3}>
                {state.detail}
              </Txt>
              <Button
                look="tonal"
                label="Try again"
                onPress={() => {
                  setAttempt(attempt + 1);
                  setState({ step: 'looking' });
                }}
              />
              {!typing && typeInstead}
            </>
          )}

          {state.step === 'looking' && typing && (
            <>
              <Txt quiet>The number is printed under the bars. Leave out the spaces if you like.</Txt>
              <TextBox
                label="Barcode number"
                value={text}
                onChange={setText}
                onSubmitEditing={() => typed !== null && look(typed)}
                keyboardType="number-pad"
                autoFocus
                maxLength={20}
                style={styles.number}
              />
              {typed === null && text.replace(/\D/g, '').length >= 12 && (
                <Txt>That isn’t a barcode. Check the digits: one of them is off.</Txt>
              )}
              <Button label="Look it up" disabled={typed === null} onPress={() => typed !== null && look(typed)} />
              {BarcodeCamera !== null && (
                <Button look="plain" icon="barcode-outline" label="Use the camera" onPress={() => setTyping(false)} />
              )}
            </>
          )}

          {state.step === 'looking' && !typing && allowed !== null && (
            <>
              {allowed ? (
                <Txt quiet>Hold a barcode in front of the camera.</Txt>
              ) : (
                <>
                  <Txt>
                    To scan, the app needs the camera. It only looks for a barcode, and no picture is saved or sent
                    anywhere.
                  </Txt>
                  <Button label="Allow it in the phone’s settings" onPress={() => Linking.openSettings()} />
                </>
              )}
              {typeInstead}
            </>
          )}
        </View>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  all: { flex: 1 },
  beside: { flexDirection: 'row' },
  narrow: { width: '42%' },
  camera: { flex: 1, overflow: 'hidden', backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  // Where to aim. The whole picture is read, so nothing has to line up with it.
  frame: { width: '78%', height: 152, borderWidth: 3, borderRadius: corner.card, borderColor: '#FFFFFF' },
  torch: { position: 'absolute', right: 16, bottom: 16, borderRadius: corner.button },
  panel: { paddingHorizontal: gutter, paddingTop: 16, gap: between },
  number: { fontSize: 24, minHeight: 60, letterSpacing: 1 },
});
