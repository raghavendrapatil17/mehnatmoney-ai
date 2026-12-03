// Optional anonymous usage counts (off by default): the browser's storage and random bytes, and a one-line counter.
import { todayInKolkata } from '@core/demoLedger';
import { configureUsage, countUsage, sendUsage, type UsageEvent } from '@core/usage';
import { reportUsage, supabase } from '@/lib/supabaseDiary';

const local = {
  get: async (key: string) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: async (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* storage blocked */ } },
  remove: async (key: string) => { try { localStorage.removeItem(key); } catch { /* storage blocked */ } },
};

/** Loads the switch and, when it is on and a server is set up, sends finished days. Never blocks or throws. */
export async function startUsage() {
  await configureUsage(local, (size) => crypto.getRandomValues(new Uint8Array(size)));
  if (supabase) await sendUsage((code, day, counts) => reportUsage('web', code, day, counts), todayInKolkata()).catch(() => undefined);
}

export const count = (event: UsageEvent) => countUsage(event, todayInKolkata());
