import { PermissionsAndroid, Platform } from 'react-native';

const permission = 'android.permission.POST_NOTIFICATIONS';
/** Android allowed it by itself until version 13. */
const needsAsking = Platform.OS === 'android' && Platform.Version >= 33;

export const mayNotify = async (): Promise<boolean> => !needsAsking || PermissionsAndroid.check(permission);

/** Has Android ask whether the app may show notifications, and says what the answer was. */
export const askToNotify = async (): Promise<boolean> =>
  !needsAsking || (await PermissionsAndroid.request(permission)) === 'granted';
