import { CalendarDays, House, Mic, SlidersHorizontal, Users } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { ReplyBox, type Flash } from '@/components/diary';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';
import { ConsentPage } from '@/features/consent/ConsentPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { setVoicePreference } from '@/lib/speech';
import { useEffect } from 'react';
import { useDiary } from './diary';
import { useLanguage } from './language';

const tabs = [
  { to: '/', key: 'tabHome', icon: House },
  { to: '/employers', key: 'employers', icon: Users },
  null, // the raised microphone
  { to: '/summary', key: 'summaryNav', icon: CalendarDays },
  { to: '/settings', key: 'settings', icon: SlidersHorizontal },
] as const;

/**
 * Khata Green shell: one phone-width column (centred on a laptop), and a bottom bar with the
 * microphone raised in the middle. The listening screen takes the whole screen.
 */
export function Layout() {
  const { mode, data, error, profileSkipped } = useDiary();
  const { language } = useLanguage();
  const location = useLocation();
  const flash = (location.state ?? {}) as Flash;
  const listening = location.pathname === '/voice';

  const voice = data?.profile.voice ?? 'female';
  useEffect(() => setVoicePreference(voice), [voice]);
  if (mode && data && listening) return <Outlet />;
  // A new diary first asks for the worker's name and mobile number (or "Skip for now").
  const setup = Boolean(mode && data && !data.profile.name && !profileSkipped);

  return <div className="min-h-dvh bg-background">
    <main className={cn('mx-auto flex max-w-md flex-col gap-4 px-5 pb-32', mode ? 'pt-5' : 'px-0 pt-0')}>
      {error && <Alert variant="destructive" className={cn(!mode && 'mx-5 mt-5')}>{t(error)}</Alert>}
      {flash.notice && <Alert className={cn('border-settled/30 bg-settled-soft text-[#05603A]', !mode && 'mx-5 mt-5')}>{t(flash.notice)}</Alert>}
      {flash.reply && <ReplyBox key={location.key} text={flash.reply} language={language} />}
      {!mode ? <ConsentPage /> : !data ? <p>{t('loading')}</p> : setup ? <ProfilePage setup /> : <Outlet />}
    </main>
    {mode && !setup && <nav aria-label={t('navigation')}
      className="fixed inset-x-0 bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto m-0 grid max-w-md list-none grid-cols-5 items-center p-0">
        {tabs.map((tab) => tab ? <li key={tab.to}>
          <NavLink to={tab.to} end={tab.to === '/'} className={({ isActive }) => cn(
            'flex min-h-[72px] flex-col items-center justify-center gap-0.5 px-1 text-center text-xs leading-tight no-underline',
            isActive ? 'font-bold text-primary' : 'font-semibold text-muted-foreground')}>
            <tab.icon aria-hidden="true" className="size-6" strokeWidth={2} />
            <span className="whitespace-nowrap">{t(tab.key)}</span>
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
