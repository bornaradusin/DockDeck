import * as Haptics from 'expo-haptics';
import { Alert } from 'react-native';

export const tap = () => Haptics.selectionAsync().catch(() => {});
export const success = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
export const failure = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});

/** Asks before something that can't be undone. */
export function confirm(title: string, message: string, action: string, destructive = true): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: action, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]),
  );
}

export function showError(e: unknown, title = 'Something went wrong') {
  failure();
  Alert.alert(title, e instanceof Error ? e.message : String(e));
}
