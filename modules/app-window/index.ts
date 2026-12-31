import { NativeModule, requireOptionalNativeModule } from 'expo';

declare class AppWindow extends NativeModule {
  /** Leaves the picture of the app out of the phone's list of recent apps. Before Android 13, no screenshots either. */
  hideInRecents(hide: boolean): Promise<void>;
  /** Makes the phone's own buttons, below the app, go with a dark or a light page. */
  matchButtons(isDark: boolean): Promise<void>;
  /** Has a screen reader go on from a view, by its React tag. False if it can't. */
  readFrom(tag: number): Promise<boolean>;
  /** Remembers which view a screen reader is on, for a page that another one opens on top of. */
  keepSpot(page: string): Promise<void>;
  /**
   * Has a screen reader go on from there, or else from the title. There's no `page` when it's a new one, and `root`
   * is the view with all of it.
   */
  startPage(page: string | null, root: number, title: number | null): Promise<void>;
}

/** Only on Android. */
export const appWindow = requireOptionalNativeModule<AppWindow>('AppWindow');
