import { requireOptionalNativeModule } from 'expo';

/** One thing to share. src/db/health.ts makes them, and says what each field is. */
type Entry = { kind: string; id: string; version: number; start: number; end: number };
type Reading = { id: string; at: number; value: number };

type HealthConnectModule = {
  /** Whether this phone has it: Android 14 or newer. */
  isAvailable(): boolean;
  /** Puts things in, or changes the ones with the same id. A few hundred at a time. */
  save(entries: Entry[]): Promise<void>;
  remove(kind: string, ids: string[]): Promise<void>;
  /** Takes out everything of a kind that this app put in. */
  clear(kind: string): Promise<void>;
  /** What other apps put in after a moment in milliseconds. Only works while the app is open. */
  read(kind: 'weight' | 'fat', since: number): Promise<Reading[]>;
  /** Android's own page about it, with what's in there and which apps can see it. */
  openSettings(): void;
};

const native = requireOptionalNativeModule<HealthConnectModule>('HealthConnect');
/** Null on phones without it. */
export const healthConnect: HealthConnectModule | null = native?.isAvailable() ? native : null;
