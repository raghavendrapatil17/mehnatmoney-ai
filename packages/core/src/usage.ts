// Optional, anonymous usage counts ("Help improve the app"), off by default. When on, the app counts a fixed list of
// events per day on the device and, once a day, sends past days' counts with a random code that changes every month.
// Never sent: the account, names, amounts, employers, dates of entries or anything said. When off, nothing is counted,
// and turning it off deletes what was stored. Each app gives its own storage and random bytes.

export const usageEvents = ['voice_understood', 'voice_unclear', 'manual_entry', 'saved', 'saved_offline', 'upload_refused',
  'spend_added', 'money_added', 'picture_shared', 'report_made', 'team_day', 'rights_asked', 'checkin_used', 'photo_read'] as const;
export type UsageEvent = typeof usageEvents[number];
export type UsageCounts = Partial<Record<UsageEvent, number>>;
export type UsageStore = { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void>; remove(key: string): Promise<void> };

const ON = 'usage-on';
const COUNTS = 'usage-counts';
const CODE = 'usage-code-';

let store: UsageStore | null = null;
let random: (size: number) => Uint8Array = () => new Uint8Array();
let enabled = false;
let queue: Promise<unknown> = Promise.resolve();

/** Adds one event to a day's counts (pure). Counts stop at 9999. */
export function addCount(all: Record<string, UsageCounts>, day: string, event: UsageEvent) {
  const today = { ...all[day] };
  today[event] = Math.min(9999, (today[event] ?? 0) + 1);
  return { ...all, [day]: today };
}

/** Days ready to send: before today and at most 14 days old (older ones are dropped). */
export function dueDays(all: Record<string, UsageCounts>, today: string) {
  const oldest = new Date(today + 'T00:00:00Z');
  oldest.setUTCDate(oldest.getUTCDate() - 14);
  const from = oldest.toISOString().slice(0, 10);
  return Object.keys(all).filter((day) => day < today && day >= from).sort();
}

/** A random 16-character code, one per month, so reports from different months cannot be linked. */
async function monthCode(day: string) {
  const key = CODE + day.slice(0, 7);
  const known = await store!.get(key);
  if (known) return known;
  const code = Array.from(random(8), (byte) => byte.toString(16).padStart(2, '0')).join('');
  await store!.set(key, code);
  return code;
}

async function readCounts(): Promise<Record<string, UsageCounts>> {
  try {
    return JSON.parse(await store!.get(COUNTS) ?? '{}');
  } catch {
    return {};
  }
}

export async function configureUsage(storage: UsageStore, makeRandom: (size: number) => Uint8Array) {
  store = storage;
  random = makeRandom;
  enabled = await storage.get(ON) === '1';
}

export const usageEnabled = () => enabled;

/** Turns counting on or off. Off deletes the stored counts and codes. */
export async function setUsageEnabled(on: boolean) {
  enabled = on;
  if (!store) return;
  if (on) return store.set(ON, '1');
  await store.remove(ON);
  await store.remove(COUNTS);
}

/** Counts one event for today, only when the worker turned this on. Never throws. */
export function countUsage(event: UsageEvent, today: string) {
  if (!enabled || !store) return;
  queue = queue.then(async () => {
    await store!.set(COUNTS, JSON.stringify(addCount(await readCounts(), today, event)));
  }).catch(() => undefined);
}

/** Sends each finished day once, then forgets it. `send` returns whether the server took it. */
export async function sendUsage(send: (code: string, day: string, counts: UsageCounts) => Promise<unknown>, today: string) {
  if (!enabled || !store) return 0;
  const all = await readCounts();
  let sent = 0;
  for (const day of dueDays(all, today)) {
    try {
      await send(await monthCode(day), day, all[day]);
      sent++;
    } catch {
      return sent;
    }
    delete all[day];
  }
  for (const day of Object.keys(all)) if (day < today && !dueDays({ [day]: {} }, today).length) delete all[day];
  await store.set(COUNTS, JSON.stringify(all));
  return sent;
}
