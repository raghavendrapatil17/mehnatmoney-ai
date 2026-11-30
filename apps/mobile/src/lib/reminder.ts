// The optional daily reminder: a local notification at 8 pm. Nothing leaves the phone.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { t } from '@core/i18n.ts';

const KEY = 'daily-reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

export async function reminderOn() {
  return (await AsyncStorage.getItem(KEY)) === '1';
}

/** Turns the 8 pm reminder on (asking permission first) or off. Returns the resulting state. */
export async function setReminder(on: boolean): Promise<'on' | 'off' | 'denied'> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!on) {
    await AsyncStorage.setItem(KEY, '0');
    return 'off';
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminders', {
      name: t('reminder'), importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') {
    await AsyncStorage.setItem(KEY, '0');
    return 'denied';
  }
  await Notifications.scheduleNotificationAsync({
    content: { title: t('reminderTitle'), body: t('reminderBody') },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 20, minute: 0, channelId: 'reminders' },
  });
  await AsyncStorage.setItem(KEY, '1');
  return 'on';
}
