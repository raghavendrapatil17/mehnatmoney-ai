// Optional anonymous usage counts (off by default): the phone's storage and random bytes, and a one-line counter.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { todayInKolkata } from '@core/demoLedger.ts';
import { reportUsage } from '@core/diaryApi.ts';
import { configureUsage, countUsage, sendUsage, type UsageEvent } from '@core/usage.ts';

/** Loads the switch and, when it is on, sends finished days. Never blocks or throws. */
export async function startUsage() {
  await configureUsage({ get: (key) => AsyncStorage.getItem(key), set: (key, value) => AsyncStorage.setItem(key, value),
    remove: (key) => AsyncStorage.removeItem(key) }, (size) => Crypto.getRandomBytes(size)).catch(() => undefined);
  await sendUsage((code, day, counts) => reportUsage('android', code, day, counts), todayInKolkata()).catch(() => undefined);
}

export const count = (event: UsageEvent) => countUsage(event, todayInKolkata());
