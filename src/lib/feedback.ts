import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** A short buzz when a set is ticked, so you can feel it without looking. */
export function buzz() {
  if (Platform.OS === 'android') {
    Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm).catch(() => {});
  } else if (Platform.OS === 'ios') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }
}
