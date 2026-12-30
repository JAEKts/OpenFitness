import type { ConfigContext, ExpoConfig } from 'expo/config';

import { withRestWidget } from './modules/rest-timer/plugin.ts';

/**
 * Gives each build made on GitHub its own version: build 12 becomes 0.2.12.
 *
 * Android refuses an update with a lower number than the app it replaces, so the number has to keep
 * going up. Builds on your own computer use app.json as it is.
 */
export default function config({ config }: ConfigContext): ExpoConfig {
  const app = config as ExpoConfig; // everything in app.json
  const build = Number(process.env.APP_BUILD ?? 0);
  if (!build) return withRestWidget(app);

  const [major, minor] = (app.version ?? '0.1').split('.');
  return withRestWidget({
    ...app,
    version: `${major}.${minor}.${build}`,
    android: { ...app.android, versionCode: build },
    ios: { ...app.ios, buildNumber: String(build) },
  });
}
