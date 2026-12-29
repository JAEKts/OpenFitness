import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';
import { PermissionsAndroid, Platform, type ViewProps } from 'react-native';

type Event<T> = (event: { nativeEvent: T }) => void;
type Props = ViewProps & {
  torch: boolean;
  /** Keeps showing the picture, but stops reading it. */
  paused: boolean;
  onReady: Event<{ hasTorch: boolean }>;
  /** The digits, as soon as two pictures in a row agree on them. */
  onScan: Event<{ text: string }>;
  onProblem: Event<{ message: string }>;
};

/** Only on an iPhone. Android has calls for these in React Native. */
type Permission = { isAllowed(): boolean | null; ask(): Promise<boolean> };
const camera = requireOptionalNativeModule<Permission>('BarcodeCamera');

/** The back camera, reading the barcodes on food. Null in the browser. Ask for the permission before showing it. */
export const BarcodeCamera: ComponentType<Props> | null = camera ? requireNativeView<Props>('BarcodeCamera') : null;

/** Asks whether the app may use the camera. The phone remembers the answer, and doesn't show the question again. */
export async function askForCamera(): Promise<boolean> {
  if (Platform.OS === 'ios') return camera?.ask() ?? false;
  return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA)) === 'granted';
}

/** Whether the app may use the camera now, without asking. */
export async function mayUseCamera(): Promise<boolean> {
  if (Platform.OS === 'ios') return camera?.isAllowed() ?? false;
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA);
}
