// Local notifications, all made on the phone; nothing leaves it.
// - daily: 8 pm "Did you record today's work?"
// - weekly: Sunday 7 pm "Tap to hear your week" (opens the app and reads the week aloud)
// - unpaid: next morning at 9, when an employer has not paid for 7 days (worked out each time the diary loads)
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { t } from '@core/i18n.ts';

export type Kind = 'daily' | 'weekly' | 'unpaid';
const key = (kind: Kind) => 'notify-' + kind;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

export async function isOn(kind: Kind) {
  return await AsyncStorage.getItem(key(kind)) === '1';
}

async function permitted() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminders', { name: t('notifications'), importance: Notifications.AndroidImportance.DEFAULT });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  return status === 'granted';
}

/** Turns one notification on (asking permission first) or off. Returns the resulting state. */
export async function setNotify(kind: Kind, on: boolean): Promise<'on' | 'off' | 'denied'> {
  await Notifications.cancelScheduledNotificationAsync(kind).catch(() => undefined);
  if (!on || !await permitted()) {
    await AsyncStorage.setItem(key(kind), '0');
    return on ? 'denied' : 'off';
  }
  await AsyncStorage.setItem(key(kind), '1');
  if (kind === 'daily') {
    await Notifications.scheduleNotificationAsync({ identifier: 'daily',
      content: { title: t('reminderTitle'), body: t('reminderBody') },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 20, minute: 0, channelId: 'reminders' } });
  } else if (kind === 'weekly') {
    await Notifications.scheduleNotificationAsync({ identifier: 'weekly',
      content: { title: t('weeklyTitle'), body: t('weeklyBody'), data: { open: 'week' } },
      // Weekday 1 is Sunday.
      trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 1, hour: 19, minute: 0, channelId: 'reminders' } });
  }
  return 'on';
}

/** Replaces tomorrow's unpaid-wages note with the current list; none when nobody is late or the note is off. */
export async function scheduleUnpaid(lines: string[]) {
  await Notifications.cancelScheduledNotificationAsync('unpaid').catch(() => undefined);
  if (!lines.length || !await isOn('unpaid')) return;
  const morning = new Date();
  morning.setDate(morning.getDate() + 1);
  morning.setHours(9, 0, 0, 0);
  await Notifications.scheduleNotificationAsync({ identifier: 'unpaid',
    content: { title: t('unpaidAlerts'), body: lines.join('\n') },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: morning, channelId: 'reminders' } });
}
