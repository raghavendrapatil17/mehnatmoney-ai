import { clearPhotos } from '@/lib/workPhotos';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { NoWorkDay, NoWorkReason } from '@core/demoLedger';
import { saveEmployerPhone, saveEmployerRate, saveNoWork } from '@/lib/supabaseDiary';
import i18next from 'i18next';
import { localizeSampleEmployers } from '@core/demoLedger';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  demoDiaryData, emptyProfile, periodSummary, sampleEmployers, sampleEntries, sampleMonth, type DiaryData, type Employer,
  type Entry, type Profile,
} from '@core/demoLedger';
import { sampleSpending } from '@core/money';
import {
  addSampleDiary, checkDiscrepancy, currentUserId, saveEmployerTerms, deleteAccount, ensureProfile, saveProfile as storeProfile, hasCurrentConsent, loadDiary, recordConsent,
  saveEmployer as storeEmployer, saveEntry as storeEntry, signInDiary, supabase, voidEntry, type EntryDraft,
  restoreBackup, saveEntries as storeEntries, createRecoveryCode, signInWithRecoveryCode,
} from '@/lib/supabaseDiary';
import { draftEntries } from '@core/insights';
import { restoreIntoDemo, type BackupPayload } from '@core/backup';
import { recentFrom, todayInKolkata } from '@core/demoLedger';
import { asLanguage, type Language } from '@core/format';

export type Mode = 'demo' | 'connected';
export type StorageError = 'connectFailed' | 'anonymousDisabled' | 'storageFailed' | 'loadFailed' | 'deleteFailed' | 'offlineNotSaved' | 'offlineDiary';

/** The browser knows it has no network; the message then says so plainly. */
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
/** A login saved on this device (Supabase keeps it in localStorage), so the diary can wait for internet. */
const savedLogin = () => Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key));

type DiaryContextValue = {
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
  deleteEverything: () => Promise<boolean>;
  /** Marks a day as having no work (not money). */
  markNoWork: (day: string, reason: NoWorkReason) => Promise<DiaryData | null>;
  /** Changes an employer's daily rate for new entries; saved days keep theirs. */
  saveRate: (employerId: string, rate: number) => Promise<DiaryData | null>;
  /** Sets or clears an employer's mobile number. */
  savePhone: (employerId: string, phone: string | null) => Promise<DiaryData | null>;
  /** Brings a checked backup into this diary; returns how many records were saved and skipped. */
  /** Item 7: opens the diary that belongs to a recovery code on this device. */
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
  const inFlight = useRef(false);
  const demo = useRef(demoStart());
  const [profileSkipped, setProfileSkipped] = useState(() => localStorage.getItem('profile-skipped') === '1');

  const queryKey = useMemo(() => ['diary', mode, generation] as const, [mode, generation]);
  useEffect(() => {
    const rename = (language: string) => {
      demo.current = { ...demo.current, employers: localizeSampleEmployers(demo.current.employers, language) };
      if (mode === 'demo') setGeneration((value) => value + 1);
    };
    i18next.on('languageChanged', rename);
    return () => i18next.off('languageChanged', rename);
  }, [mode]);
  const queryFn = useCallback(async () => mode === 'connected'
    ? loadDiary()
    : ({ ...demoDiaryData(demo.current.employers, demo.current.entries, demo.current.profile), noWork: demo.current.noWork ?? [] }), [mode]);
  // Speed: the last 120 days load first so Home opens at once; the full history loads at the same time and replaces it.
  const recent = useQuery({
    queryKey: ['diary-recent', mode, generation], enabled: mode === 'connected', staleTime: Infinity,
    queryFn: () => loadDiary({ since: recentFrom(todayInKolkata()) }),
  });
  const query = useQuery({ queryKey, queryFn, enabled: mode !== null, staleTime: Infinity, placeholderData: recent.data });

  useEffect(() => {
    if (query.isError) setError(offline() ? 'offlineDiary' : 'loadFailed');
  }, [query.isError]);

  // Internet is back: clear the no-internet message and load the diary again.
  useEffect(() => {
    const back = () => {
      setError((current) => current === 'offlineDiary' || current === 'offlineNotSaved' ? null : current);
      void queryClient.refetchQueries({ queryKey: ['diary'] });
      void queryClient.refetchQueries({ queryKey: ['diary-recent'] });
    };
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, [queryClient]);

  // Reopen a saved diary for a returning user who agreed to the current consent text.
  useEffect(() => {
    if (!supabase) return;
    const auth = supabase.auth;
    let active = true;
    const { data: { subscription } } = auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setMode((current) => current === 'connected' ? null : current);
        setGeneration((value) => value + 1);
        queryClient.removeQueries({ queryKey: ['diary'] });
      }
    });
    void auth.getSession().then(async ({ data, error: sessionError }) => {
      if (sessionError) throw sessionError;
      if (!active || !data.session || !hasCurrentConsent(data.session)) return;
      const language = asLanguage(data.session.user.user_metadata.diary_language);
      // Without internet the saved login is enough to open the diary screen; the profile row is checked next time.
      await ensureProfile(data.session, language).catch((cause) => { if (!offline()) throw cause; });
      if (active) setMode((current) => current ?? 'connected');
    }).catch(() => {
      if (!active) return;
      if (offline() && savedLogin()) {
        setError('offlineDiary');
        setMode((current) => current ?? 'connected');
      } else setError('loadFailed');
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
      setError(offline() ? 'offlineNotSaved' : failure);
      return null;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [queryClient, queryKey, queryFn]);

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
    mode, checking, data: query.data, busy, error, connect, startDemo, leave,
    saveEmployer: (employer) => run(async () => {
      if (mode === 'connected') return storeEmployer(employer);
      if (!demo.current.employers.some((item) => item.id === employer.id)) {
        demo.current = { ...demo.current, employers: [...demo.current.employers, employer] };
      }
    }),
    saveEntry: (entry) => run(async () => {
      if (mode === 'connected') return storeEntry(entry);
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
      if (mode === 'connected') return storeEntries(entries);
      const fresh = entries.filter((entry) => !demo.current.entries.some((item) => item.id === entry.id));
      demo.current = { ...demo.current, entries: [...demo.current.entries, ...fresh.flatMap((entry) => draftEntries(entry))] };
    }),
    undo: (entry) => run(async () => {
      if (!entry.commandId) return;
      if (mode === 'connected') return voidEntry(entry.commandId);
      demo.current = {
        ...demo.current,
        entries: demo.current.entries.map((item) => item.commandId === entry.commandId ? { ...item, voided: true } : item),
      };
    }),
    addSample: (name, month) => run(() => addSampleDiary(name, month)),
    clearDemo: () => run(async () => {
      await clearPhotos();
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
    skipProfile: () => {
      setProfileSkipped(true);
      if (mode === 'connected') localStorage.setItem('profile-skipped', '1');
    },
    recover: async (code) => {
      if (!supabase || inFlight.current) return 'failed';
      inFlight.current = true;
      setBusy(true);
      setError(null);
      try {
        if (!await signInWithRecoveryCode(code)) return 'wrong';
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
        await clearPhotos();
        queryClient.removeQueries({ queryKey: ['diary'] });
        queryClient.removeQueries({ queryKey: ['discrepancy'] });
        setGeneration((value) => value + 1);
        setMode(null);
        return true;
      } catch {
        setError(offline() ? 'offlineNotSaved' : 'deleteFailed');
        return false;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
  }), [mode, checking, query.data, busy, error, connect, startDemo, leave, run, queryClient, profileSkipped]);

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
