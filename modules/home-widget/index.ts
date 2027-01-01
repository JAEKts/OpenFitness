import { requireOptionalNativeModule } from 'expo';

/** Today's food, or the next workout. */
export type WidgetName = 'day' | 'workout';

type HomeWidgetModule = {
  /** Whether someone has put this one on their home screen. */
  isUsed(which: WidgetName): boolean;
  /**
   * What it shows, as JSON: see src/db/widget.ts and src/db/workout-widget.ts. The phone keeps it, and draws it anew
   * after midnight.
   */
  set(which: WidgetName, data: string): void;
  /** Whether the home screen lets an app offer its own widget. */
  canPin(): boolean;
  /** Asks to put one on the home screen. */
  pin(which: WidgetName): void;
};

/** The widgets for the home screen. Null in the browser. */
export const homeWidget = requireOptionalNativeModule<HomeWidgetModule>('HomeWidget');
