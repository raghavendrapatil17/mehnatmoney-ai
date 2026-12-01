// Screenshot and screen-recording blocking (Android FLAG_SECURE). On by default: the diary holds wages,
// employers and a mobile number. It also hides the app's content in the recent-apps list.
// The "Share as picture" button still works: it draws the card itself rather than taking a screenshot.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ScreenCapture from 'expo-screen-capture';

const KEY = 'block-screenshots';
const TAG = 'diary';

export async function screenshotsBlocked() {
  return await AsyncStorage.getItem(KEY) !== '0';
}

/** Applies the saved choice; call once when the app starts. */
export async function applyScreenshotSetting() {
  if (await screenshotsBlocked()) await ScreenCapture.preventScreenCaptureAsync(TAG).catch(() => undefined);
}

export async function setScreenshotsBlocked(blocked: boolean) {
  await AsyncStorage.setItem(KEY, blocked ? '1' : '0');
  if (blocked) await ScreenCapture.preventScreenCaptureAsync(TAG).catch(() => undefined);
  else await ScreenCapture.allowScreenCaptureAsync(TAG).catch(() => undefined);
}
