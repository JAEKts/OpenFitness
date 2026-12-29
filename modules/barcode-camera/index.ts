import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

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

/**
 * The back camera, reading the barcodes on food. Null on an iPhone and in the browser, which don't
 * have it yet. Ask for the camera permission before showing it.
 */
export const BarcodeCamera: ComponentType<Props> | null = requireOptionalNativeModule('BarcodeCamera')
  ? requireNativeView<Props>('BarcodeCamera')
  : null;
