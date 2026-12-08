// Diary state for the app: tab-only demo or saved diary, through TanStack Query. Ported from the web app.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { count } from '@/lib/usage';
import type { NoWorkDay, NoWorkReason } from '@core/demoLedger.ts';
import { saveEmployerPhone, saveEmployerRate, saveNoWork } from '@core/diaryApi.ts';
import i18next from 'i18next';
import { localizeSampleEmployers } from '@core/demoLedger.ts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  demoDiaryData, emptyProfile, periodSummary, sampleEmployers, sampleEntries, sampleMonth, type DiaryData, type Employer,
  type Entry, type Profile,
} from '@core/demoLedger.ts';
import { sampleSpending } from '@core/money.ts';
import { clearPhotos } from '@/lib/work-photos';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sealedStorage } from '@/lib/vault';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import { applyOutbox, draftEntries, failedItems, outboxKey, waitingItems, type OutboxItem } from '@core/insights.ts';

// Offline mode: confirmed writes wait in an outbox on the phone, and the last loaded diary is cached,
// so the worker can keep recording without internet. Each draft keeps its UUID, so an upload retried
// after a dropped connection never saves twice (rule 4).
const OUTBOX = 'outbox';
const CACHE = 'diary-cache';

async function online() {
  const state = await Network.getNetworkStateAsync().catch(() => null);
  return !state || (state.isConnected !== false && state.isInternetReachable !== false);
}

const isNetworkError = (cause: unknown) =>
  /network|fetch|timed? ?out|abort|connection/i.test(String((cause as { message?: string } | null)?.message ?? cause));

function send(item: OutboxItem) {
  if (item.type === 'entry') return storeEntry(item.draft);
  if (item.type === 'batch') return storeEntries(item.drafts);
  if (item.type === 'employer') return storeEmployer(item.employer);
  return voidEntry(item.commandId);
}
import {
  addSampleDiary, checkDiscrepancy, currentUserId, saveEmployerTerms, deleteAccount, ensureProfile, saveProfile as storeProfile, hasCurrentConsent, loadDiary, recordConsent,
  saveEmployer as storeEmployer, saveEntry as storeEntry, signInDiary, voidEntry, type EntryDraft, restoreBackup,
  saveEntries as storeEntries, createRecoveryCode, signInWithRecoveryCode, CONSENT_VERSION,
} from '@core/diaryApi.ts';

/** Set while this phone holds a diary the worker agreed to (current consent text), so reopening goes straight in. */
const CONSENTED = 'diary-consented';
import { restoreIntoDemo, type BackupPayload } from '@core/backup.ts';
import { recentFrom, todayInKolkata } from '@core/demoLedger.ts';
import { asLanguage, type Language } from '@core/format.ts';
import { supabase } from '@/lib/supabase';

/** A one-off message for the next screen: a notice key and/or a spoken reply already read aloud. */
export type Flash = {
  notice?: 'saved' | 'stored' | 'undone' | 'deleted' | 'accountDeleted' | 'sampleAdded' | 'notSaved' | 'profileSaved'
    | 'synced' | 'syncFailed' | 'offlineNow' | 'lockOn' | 'lockOff' | 'termsSaved';
  reply?: string;
};

export type Mode = 'demo' | 'connected';
export type StorageError = 'connectFailed' | 'anonymousDisabled' | 'storageFailed' | 'loadFailed' | 'deleteFailed';

type DiaryContextValue = {
  flash: Flash | null;
  setFlash: (flash: Flash | null) => void;
  mode: Mode | null;
  checking: boolean;
  data: DiaryData | undefined;
  busy: boolean;
  error: StorageError | null;
  connect: (language: Language) => Promise<boolean>;
  startDemo: () => void;
  leave: () => void;
  saveEmployer: (employer: Employer) => Promise<DiaryData | null>;
  saveEntry: (entry: EntryDraft) => Promise<DiaryData | null>;
  /** Several confirmed drafts, saved together: all or none. */
  saveEntries: (entries: EntryDraft[]) => Promise<DiaryData | null>;
  undo: (entry: Entry) => Promise<DiaryData | null>;
  addSample: (name: string, month: string) => Promise<DiaryData | null>;
  clearDemo: () => Promise<DiaryData | null>;
  saveProfile: (profile: Profile) => Promise<DiaryData | null>;
  saveTerms: (employerId: string, period: 'day' | 'week' | 'month', advanceCut?: number) => Promise<DiaryData | null>;
  /** The worker chose "Skip for now" on the account screen. */
  profileSkipped: boolean;
  skipProfile: () => void;
  /** No internet: the diary shown is the copy kept on the phone. */
  offline: boolean;
  /** Confirmed entries waiting to upload. */
  waiting: number;
  uploadNow: () => void;
  /** Uploads the server refused, kept on the phone for Retry, Edit or Discard. */
  failed: OutboxItem[];
  retryFailed: (key: string) => Promise<void>;
  discardFailed: (key: string) => Promise<void>;
  deleteEverything: () => Promise<boolean>;
  /** Marks a day as having no work (not money). */
  markNoWork: (day: string, reason: NoWorkReason) => Promise<DiaryData | null>;
  /** Changes an employer's daily rate for new entries; saved days keep theirs. */
  saveRate: (employerId: string, rate: number) => Promise<DiaryData | null>;
  /** Sets or clears an employer's mobile number. */
  savePhone: (employerId: string, phone: string | null) => Promise<DiaryData | null>;
  /** Brings a checked backup into this diary; returns how many records were saved and skipped. Needs internet. */
  /** Item 7: opens the diary that belongs to a recovery code on this phone. */
  recover: (code: string) => Promise<'ok' | 'wrong' | 'pending' | 'failed'>;
  /** Item 7: a new recovery code for this diary (shown once), or null on failure. */
  makeRecovery: () => Promise<string | null>;
  restore: (backup: BackupPayload) => Promise<{ employers: number; entries: number; skipped: number } | null>;
};

const DiaryContext = createContext<DiaryContextValue | null>(null);

/** The tab-only demo: two sample employers, a month of work, and some labelled sample spending. */
const demoStart = (): { employers: Employer[]; entries: Entry[]; profile: Profile; noWork?: NoWorkDay[] } =>
  ({ employers: localizeSampleEmployers(sampleEmployers, i18next.language), entries: [...sampleEntries, ...sampleSpending(sampleMonth)], profile: emptyProfile });

export function useDiary() {
  const value = useContext(DiaryContext);
  if (!value) throw new Error('useDiary must be used inside DiaryProvider');
  return value;
}

export function DiaryProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode | null>(null);
  const [generation, setGeneration] = useState(0);
  const [checking, setChecking] = useState(Boolean(supabase));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<StorageError | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const inFlight = useRef(false);
  const demo = useRef(demoStart());
  const [profileSkipped, setProfileSkipped] = useState(false);
  useEffect(() => {
    void AsyncStorage.getItem('profile-skipped').then((value) => { if (value === '1') setProfileSkipped(true); });
  }, []);

  const [outbox, setOutboxState] = useState<OutboxItem[]>([]);
  const outboxRef = useRef<OutboxItem[]>([]);
  const [offline, setOffline] = useState(false);
  const flushing = useRef(false);
  const setOutbox = useCallback(async (items: OutboxItem[]) => {
    outboxRef.current = items;
    setOutboxState(items);
    await sealedStorage.setItem(OUTBOX, JSON.stringify(items));
  }, []);
  useEffect(() => {
    void sealedStorage.getItem(OUTBOX).then((stored) => {
      if (!stored) return;
      outboxRef.current = JSON.parse(stored) as OutboxItem[];
      setOutboxState(outboxRef.current);
    });
  }, []);

  const queryKey = useMemo(() => ['diary', mode, generation] as const, [mode, generation]);
  useEffect(() => {
    const rename = (language: string) => {
      demo.current = { ...demo.current, employers: localizeSampleEmployers(demo.current.employers, language) };
      if (mode === 'demo') setGeneration((value) => value + 1);
    };
    i18next.on('languageChanged', rename);
    return () => i18next.off('languageChanged', rename);
  }, [mode]);
  const queryFn = useCallback(async () => {
    if (mode !== 'connected') return ({ ...demoDiaryData(demo.current.employers, demo.current.entries, demo.current.profile), noWork: demo.current.noWork ?? [] });
    try {
      const fresh = await loadDiary();
      await sealedStorage.setItem(CACHE, JSON.stringify(fresh));
      setOffline(false);
      return applyOutbox(fresh, outboxRef.current);
    } catch (cause) {
      const cached = await sealedStorage.getItem(CACHE);
      if (cached && (isNetworkError(cause) || !await online())) {
        setOffline(true);
        return applyOutbox(JSON.parse(cached) as DiaryData, outboxRef.current);
      }
      throw cause;
    }
  }, [mode]);

  /** Sends a confirmed write now, or keeps it in the outbox when there is no internet. */
  const sendOrQueue = useCallback(async (item: OutboxItem) => {
    if (!waitingItems(outboxRef.current).length && await online()) {
      try {
        return await send(item);
      } catch (cause) {
        if (!isNetworkError(cause) && await online()) throw cause;
      }
    }
    count('saved_offline');
    await setOutbox([...outboxRef.current, item]);
  }, [setOutbox]);
  // Speed: the diary saved on the phone (sealed) is shown at once while the fresh copy loads, so Home opens without
  // waiting for the internet. Writes and replies still use the stored values once they arrive.
  const [savedCopy, setSavedCopy] = useState<DiaryData | null>(null);
  useEffect(() => {
    void sealedStorage.getItem(CACHE).then((stored) => {
      if (stored) setSavedCopy(JSON.parse(stored) as DiaryData);
    }).catch(() => undefined);
  }, []);
  // With no saved copy (a new phone), the last 120 days load first so Home opens quickly; the full diary replaces it.
  const recent = useQuery({
    queryKey: ['diary-recent', mode, generation], enabled: mode === 'connected' && !savedCopy, staleTime: Infinity,
    queryFn: async () => applyOutbox(await loadDiary({ since: recentFrom(todayInKolkata()) }), outboxRef.current),
  });
  const query = useQuery({
    queryKey, queryFn, enabled: mode !== null, staleTime: Infinity,
    placeholderData: mode === 'connected' ? (savedCopy ? applyOutbox(savedCopy, outboxRef.current) : recent.data) : undefined,
  });

  useEffect(() => {
    if (query.isError) setError('loadFailed');
  }, [query.isError]);

  // Remember that this phone holds an agreed diary, so the next start opens it at once (also with no internet).
  useEffect(() => {
    if (mode === 'connected') void AsyncStorage.setItem(CONSENTED, CONSENT_VERSION).catch(() => undefined);
  }, [mode]);

  // Reopen a saved diary for a returning user who agreed to the current consent text.
  useEffect(() => {
    if (!supabase) return;
    void AsyncStorage.getItem(CONSENTED).then((version) => {
      if (version !== CONSENT_VERSION) return;
      setMode((current) => current ?? 'connected');
      setChecking(false);
    }).catch(() => undefined);
    const auth = supabase.auth;
    let active = true;
    const { data: { subscription } } = auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        void AsyncStorage.removeItem(CONSENTED).catch(() => undefined);
        setMode((current) => current === 'connected' ? null : current);
        setGeneration((value) => value + 1);
        queryClient.removeQueries({ queryKey: ['diary'] });
      }
    });
    void auth.getSession().then(async ({ data, error: sessionError }) => {
      // No internet: keep the diary this phone already opened (the saved copy shows until the server answers).
      if (sessionError) return;
      if (!active) return;
      if (!data.session || !hasCurrentConsent(data.session)) {
        // The login is gone or the consent text changed: ask again.
        await AsyncStorage.removeItem(CONSENTED);
        setMode((current) => current === 'connected' ? null : current);
        return;
      }
      setMode((current) => current ?? 'connected');
      const language = asLanguage(data.session.user.user_metadata.diary_language);
      await ensureProfile(data.session, language).catch(() => undefined);
    }).catch(() => {
      if (active) setError('loadFailed');
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  /** Runs one write at a time, then reloads the diary so replies use stored values. */
  const run = useCallback(async (write: () => Promise<unknown>, failure: StorageError = 'storageFailed') => {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await write();
      void queryClient.invalidateQueries({ queryKey: ['discrepancy'] });
      return await queryClient.fetchQuery({ queryKey, queryFn, staleTime: 0 });
    } catch {
      setError(failure);
      return null;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [queryClient, queryKey, queryFn]);

  /**
   * Uploads waiting entries in order. A write the server refuses is not dropped: it is marked as failed and kept on
   * the phone, where the worker can Retry, Edit or Discard it. The rest carry on uploading.
   */
  const flush = useCallback(async () => {
    if (flushing.current || mode !== 'connected' || !waitingItems(outboxRef.current).length || !await online()) return;
    flushing.current = true;
    let refused = false;
    try {
      for (;;) {
        const item = outboxRef.current.find((next) => !next.failed);
        if (!item) break;
        const key = outboxKey(item);
        try {
          await send(item);
          await setOutbox(outboxRef.current.filter((next) => next !== item));
        } catch (cause) {
          if (isNetworkError(cause)) break;
          refused = true;
          count('upload_refused');
          await setOutbox(outboxRef.current.map((next) => outboxKey(next) === key && next === item ? { ...next, failed: true } : next));
        }
      }
    } finally {
      flushing.current = false;
    }
    if (refused) setFlash({ notice: 'syncFailed' });
    else if (!waitingItems(outboxRef.current).length) setFlash({ notice: 'synced' });
    await queryClient.fetchQuery({ queryKey, queryFn, staleTime: 0 }).catch(() => undefined);
  }, [mode, queryClient, queryKey, queryFn, setOutbox]);

  // Upload when the app opens, comes back to the front, or the internet returns.
  useEffect(() => {
    if (mode !== 'connected') return;
    void flush();
    const network = Network.addNetworkStateListener((state) => {
      if (state.isConnected) void flush();
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void flush();
    });
    return () => {
      network.remove();
      app.remove();
    };
  }, [mode, flush, outbox.length]);

  const connect = useCallback(async (language: Language) => {
    if (!supabase || inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const session = await signInDiary(language);
      await recordConsent(session, language);
      setGeneration((value) => value + 1);
      setMode('connected');
      return true;
    } catch (cause) {
      const disabled = typeof cause === 'object' && cause !== null && 'code' in cause
        && cause.code === 'anonymous_provider_disabled';
      setError(disabled ? 'anonymousDisabled' : 'connectFailed');
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);

  const startDemo = useCallback(() => {
    demo.current = demoStart();
    setProfileSkipped(false);
    setError(null);
    setGeneration((value) => value + 1);
    setMode('demo');
  }, []);

  const leave = useCallback(() => {
    setError(null);
    setMode(null);
  }, []);

  const value = useMemo<DiaryContextValue>(() => ({
    flash, setFlash, mode, checking, data: query.data, busy, error, connect, startDemo, leave,
    saveEmployer: (employer) => run(async () => {
      if (mode === 'connected') return sendOrQueue({ type: 'employer', employer });
      if (!demo.current.employers.some((item) => item.id === employer.id)) {
        demo.current = { ...demo.current, employers: [...demo.current.employers, employer] };
      }
    }),
    saveEntry: (entry) => run(async () => {
      if (mode === 'connected') return sendOrQueue({ type: 'entry', draft: entry });
      // The draft id is the idempotency key: a repeated tap saves nothing new.
      if (demo.current.entries.some((item) => item.id === entry.id)) return;
      const additions: Entry[] = [{
        id: entry.id, employerId: entry.employerId, kind: entry.kind, day: entry.day, amount: entry.amount, commandId: entry.id,
        work: entry.work, category: entry.category, party: entry.party, goods: entry.goods,
      }];
      if (entry.paymentAmount !== undefined) {
        additions.push({
          id: entry.id + '-payment', commandId: entry.id, employerId: entry.employerId,
          kind: 'payment', day: entry.day, amount: entry.paymentAmount,
        });
      }
      demo.current = { ...demo.current, entries: [...demo.current.entries, ...additions] };
    }),
    saveEntries: (entries) => run(async () => {
      if (mode === 'connected') return sendOrQueue({ type: 'batch', drafts: entries });
      const fresh = entries.filter((entry) => !demo.current.entries.some((item) => item.id === entry.id));
      demo.current = { ...demo.current, entries: [...demo.current.entries, ...fresh.flatMap((entry) => draftEntries(entry))] };
    }),
    undo: (entry) => run(async () => {
      if (!entry.commandId) return;
      // Not uploaded yet: it simply leaves the outbox.
      if (mode === 'connected' && entry.pending) {
        return setOutbox(outboxRef.current.filter((item) => !(item.type === 'entry' && item.draft.id === entry.commandId))
          .map((item) => item.type === 'batch' ? { ...item, drafts: item.drafts.filter((draft) => draft.id !== entry.commandId) } : item)
          .filter((item) => item.type !== 'batch' || item.drafts.length > 0));
      }
      if (mode === 'connected') return sendOrQueue({ type: 'void', commandId: entry.commandId });
      demo.current = {
        ...demo.current,
        entries: demo.current.entries.map((item) => item.commandId === entry.commandId ? { ...item, voided: true } : item),
      };
    }),
    addSample: (name, month) => run(() => addSampleDiary(name, month)),
    clearDemo: () => run(async () => {
      clearPhotos();
      demo.current = { employers: [], entries: [], profile: demo.current.profile };
    }),
    markNoWork: (day, reason) => run(async () => {
      if (mode === 'connected') return saveNoWork(day, reason);
      demo.current = { ...demo.current, noWork: [...(demo.current.noWork ?? []).filter((item) => item.day !== day), { day, reason }] };
    }),
    saveRate: (employerId, rate) => run(async () => {
      if (mode === 'connected') return saveEmployerRate(employerId, rate);
      demo.current = { ...demo.current, employers: demo.current.employers.map((employer) => employer.id === employerId ? { ...employer, rate } : employer) };
    }),
    savePhone: (employerId, phone) => run(async () => {
      if (mode === 'connected') return saveEmployerPhone(employerId, phone);
      demo.current = { ...demo.current, employers: demo.current.employers.map((employer) =>
        employer.id === employerId ? { ...employer, phone: phone || undefined } : employer) };
    }),
    saveTerms: (employerId, period, advanceCut) => run(async () => {
      if (mode === 'connected') return saveEmployerTerms(employerId, period, advanceCut);
      demo.current = { ...demo.current, employers: demo.current.employers.map((employer) =>
        employer.id === employerId ? { ...employer, period, advanceCut: advanceCut || undefined } : employer) };
    }),
    saveProfile: (profile) => run(async () => {
      if (mode === 'connected') return storeProfile(await currentUserId(), profile);
      demo.current = { ...demo.current, profile };
    }),
    profileSkipped,
    offline,
    waiting: waitingItems(outbox).length,
    failed: failedItems(outbox),
    retryFailed: async (key) => {
      await setOutbox(outboxRef.current.map((item) => outboxKey(item) === key ? { ...item, failed: false } : item));
      await flush();
    },
    discardFailed: async (key) => {
      await setOutbox(outboxRef.current.filter((item) => outboxKey(item) !== key));
      await queryClient.invalidateQueries({ queryKey: ['diary'] });
    },
    uploadNow: () => void flush(),
    skipProfile: () => {
      setProfileSkipped(true);
      if (mode === 'connected') void AsyncStorage.setItem('profile-skipped', '1');
    },
    recover: async (code) => {
      if (!supabase || inFlight.current) return 'failed';
      // Entries still on this phone belong to the diary open now; they must not upload into the recovered one.
      if (outboxRef.current.length) return 'pending';
      inFlight.current = true;
      setBusy(true);
      setError(null);
      try {
        if (!await signInWithRecoveryCode(code)) return 'wrong';
        await AsyncStorage.removeItem(CACHE);
        setSavedCopy(null);
        queryClient.removeQueries({ queryKey: ['diary'] });
        queryClient.removeQueries({ queryKey: ['crew'] });
        setGeneration((value) => value + 1);
        setMode('connected');
        return 'ok';
      } catch {
        return 'failed';
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    makeRecovery: async () => {
      if (mode !== 'connected') return null;
      try {
        return await createRecoveryCode();
      } catch {
        return null;
      }
    },
    restore: async (backup) => {
      let counts = { employers: 0, entries: 0, skipped: 0 };
      const result = await run(async () => {
        if (mode === 'connected') {
          counts = await restoreBackup(backup);
          return;
        }
        const current = ({ ...demoDiaryData(demo.current.employers, demo.current.entries, demo.current.profile), noWork: demo.current.noWork ?? [] });
        const restored = restoreIntoDemo(backup, demo.current.employers, demo.current.entries, current);
        demo.current = { ...demo.current, employers: restored.employers, entries: restored.entries };
        counts = restored.counts;
      });
      return result ? counts : null;
    },
    deleteEverything: async () => {
      if (inFlight.current) return false;
      inFlight.current = true;
      setBusy(true);
      setError(null);
      try {
        // No reload afterwards: the account no longer exists.
        await deleteAccount();
        clearPhotos();
        await AsyncStorage.removeItem(CONSENTED);
        await setOutbox([]);
        await AsyncStorage.removeItem(CACHE);
        setSavedCopy(null);
        queryClient.removeQueries({ queryKey: ['diary'] });
        queryClient.removeQueries({ queryKey: ['discrepancy'] });
        setGeneration((value) => value + 1);
        setMode(null);
        return true;
      } catch {
        setError('deleteFailed');
        return false;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
  }), [flash, mode, checking, query.data, busy, error, connect, startDemo, leave, run, queryClient, profileSkipped,
    offline, outbox, flush, sendOrQueue, setOutbox]);

  return <DiaryContext.Provider value={value}>{children}</DiaryContext.Provider>;
}

/** Discrepancy for one employer and month: from the database when a statement is stored, else from entries. */
export function useDiscrepancy(employerId: string, month: string) {
  const { mode, data } = useDiary();
  const statement = data?.entries.findLast((entry) => entry.kind === 'statement' && !entry.voided
    && entry.employerId === employerId && entry.day.startsWith(month));
  const local = data && employerId && month ? periodSummary(data.entries, month, employerId) : null;
  const stored = useQuery({
    queryKey: ['discrepancy', statement?.id],
    queryFn: () => checkDiscrepancy(statement!.id),
    enabled: mode === 'connected' && Boolean(statement),
  });
  if (!local) return null;
  if (mode === 'connected' && statement) {
    if (!stored.data) return { ...local, loading: stored.isPending };
    return { ...local, ...stored.data, loading: false };
  }
  return { ...local, loading: false };
}
