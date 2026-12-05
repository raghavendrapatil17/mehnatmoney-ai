import { CalendarDays, House, Mic, Users, Wallet } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Alert } from '@/components/ui/alert';
import type { Flash } from '@/components/diary';
import { Toast } from '@/components/Toast';
import { useSnackbar } from '@/components/Snackbar';
import { languageNames } from '@/locales/i18n';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';
import { ConsentPage } from '@/features/consent/ConsentPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { INTRO_KEY, IntroSlides } from '@/features/consent/IntroSlides';
import { setVoicePreference } from '@/lib/speech';
import { Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { useDiary } from './diary';
import { useLanguage } from './language';

const tabs = [
  { to: '/', key: 'tabHome', icon: House },
  { to: '/employers', key: 'employers', icon: Users },
  null, // the raised microphone
  { to: '/summary', key: 'summaryNav', icon: CalendarDays },
  { to: '/money', key: 'moneyTab', icon: Wallet },
] as const;

/**
 * Khata Green shell: one phone-width column (centred on a laptop), and a bottom bar with the
 * microphone raised in the middle. The listening screen takes the whole screen.
 */
let lastLanguage: string | null = null;

/** Whether the browser has a network, updated as it comes and goes. */
function useOnline() {
  return useSyncExternalStore((change) => {
    window.addEventListener('online', change);
    window.addEventListener('offline', change);
    return () => { window.removeEventListener('online', change); window.removeEventListener('offline', change); };
  }, () => navigator.onLine);
}

export function Layout() {
  const { mode, data, error, profileSkipped } = useDiary();
  const { language } = useLanguage();
  const location = useLocation();
  const flash = (location.state ?? {}) as Flash;
  const listening = location.pathname === '/voice';
  const online = useOnline();

  const snackbar = useSnackbar();
  useEffect(() => {
    // Screens re-mount in the new language, so the last one shown is kept outside the component.
    if (lastLanguage && lastLanguage !== language) snackbar.show(t('languageChanged', { language: languageNames[language] }));
    lastLanguage = language;
  }, [language, snackbar]);
  const [introSeen, setIntroSeen] = useState(() => localStorage.getItem(INTRO_KEY) === '1');
  const voice = data?.profile.voice ?? 'female';
  useEffect(() => setVoicePreference(voice), [voice]);
  if (mode && data && listening) return <Suspense fallback={<p>{t('loading')}</p>}><Outlet /></Suspense>;
  // First launch: what the app is, before language and consent.
  if (!mode && !introSeen) return <IntroSlides onDone={() => setIntroSeen(true)} />;
  // A new diary first asks for the worker's name and mobile number (or "Skip for now").
  const setup = Boolean(mode && data && !data.profile.name && !profileSkipped);

  return <div className="min-h-dvh bg-background">
    <main className={cn('mx-auto flex max-w-md flex-col gap-4 px-5 pb-32 max-[300px]:px-2', mode ? 'pt-5' : 'px-0 pt-0')}>
      {error && <Alert variant="destructive" className={cn(!mode && 'mx-5 mt-5')}>{t(error)}</Alert>}
      <Toast flash={flash} id={location.key} language={language} />
      {!mode ? <ConsentPage /> : !data || (data.partial && location.pathname !== '/') ? (error === 'offlineDiary' ? null : !online ? <Alert>{t('offlineDiary')}</Alert> : <p>{t('loading')}</p>) : setup ? <ProfilePage setup /> : <Suspense fallback={<p>{t('loading')}</p>}><Outlet /></Suspense>}
    </main>
    {mode && !setup && <nav aria-label={t('navigation')}
      className="fixed inset-x-0 bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto m-0 grid max-w-md list-none grid-cols-5 items-center p-0">
        {tabs.map((tab) => tab ? <li key={tab.to}>
          <NavLink to={tab.to} end={tab.to === '/'} className={({ isActive }) => cn(
            'flex min-h-[72px] flex-col items-center justify-center gap-0.5 px-1 text-center text-xs leading-tight no-underline',
            isActive ? 'font-bold text-primary' : 'font-semibold text-muted-foreground')}>
            <tab.icon aria-hidden="true" className="size-6" strokeWidth={2} />
            <span className="max-w-full [overflow-wrap:anywhere]">{t(tab.key)}</span>
          </NavLink>
        </li> : <li key="mic" className="flex justify-center">
          <Link to="/voice" aria-label={t('voice')}
            className="-mt-8 grid size-[68px] place-items-center rounded-full border-4 border-background bg-marigold text-foreground shadow-lg transition active:scale-95">
            <Mic aria-hidden="true" className="size-[30px]" strokeWidth={2.2} />
          </Link>
        </li>)}
      </ul>
    </nav>}
  </div>;
}
