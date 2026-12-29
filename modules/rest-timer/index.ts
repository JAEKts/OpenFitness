import { NativeModule, requireOptionalNativeModule } from 'expo';

/** A rest that's running. Times are in milliseconds since 1970. */
export type Rest = {
  startedAt: number;
  endsAt: number;
  /** What comes after it, in two parts: "Set 3, 225 lb × 5" and "Squat (Barbell)". */
  title: string;
  text: string;
};

declare class RestTimer extends NativeModule<{ onChange: () => void }> {
  start(seconds: number, title: string, text: string): void;
  add(seconds: number): void;
  stop(): void;
  current(): Rest | null;
}

/**
 * Android's own countdown, which keeps going with the phone locked and the app closed. Null on an
 * iPhone and in the browser, which don't have one yet.
 */
export const restTimer = requireOptionalNativeModule<RestTimer>('RestTimer');
