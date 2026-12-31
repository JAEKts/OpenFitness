import { requireOptionalNativeModule } from 'expo';

type HomeWidgetModule = {
  /** Whether someone has put the widget on their home screen. */
  isUsed(): boolean;
  /** What it shows, as JSON: see src/db/widget.ts. The phone keeps it, and draws it anew after midnight. */
  set(data: string): void;
  /** Whether the home screen lets an app offer its own widget. */
  canPin(): boolean;
  /** Asks to put the widget on the home screen. */
  pin(): void;
};

/** The widget with today's calories and macros. Null in the browser. */
export const homeWidget = requireOptionalNativeModule<HomeWidgetModule>('HomeWidget');
