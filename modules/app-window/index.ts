import { NativeModule, requireOptionalNativeModule } from 'expo';

declare class AppWindow extends NativeModule {
  /** Leaves the picture of the app out of the phone's list of recent apps. Before Android 13, no screenshots either. */
  hideInRecents(hide: boolean): Promise<void>;
  /** Makes the phone's own buttons, below the app, go with a dark or a light page. */
  matchButtons(isDark: boolean): Promise<void>;
}

/** Only on Android. */
export const appWindow = requireOptionalNativeModule<AppWindow>('AppWindow');
