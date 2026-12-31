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
  /** With `buzz` it vibrates at the end, and with `sound` it plays the phone's sound for notifications. */
  start(seconds: number, title: string, text: string, buzz: boolean, sound: boolean): void;
  add(seconds: number): void;
  stop(): void;
  current(): Rest | null;
  /** Only on an iPhone. Android has a call for it in React Native. */
  askToNotify?(): Promise<void>;
}

/** The phone's own countdown, which keeps going with the phone locked and the app closed. Null in the browser. */
export const restTimer = requireOptionalNativeModule<RestTimer>('RestTimer');
