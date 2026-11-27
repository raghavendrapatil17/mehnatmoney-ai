import { CalendarDays, House, Mic, PencilLine, Settings, Users } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { ReplyBox, type Flash } from '@/components/diary';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';
import { ConsentPage } from '@/features/consent/ConsentPage';
import { useDiary } from './diary';
import { useLanguage } from './language';
import { LanguageSwitch } from './LanguageSwitch';

const links = [
  { to: '/', key: 'home', icon: House },
  { to: '/voice', key: 'voice', icon: Mic },
  { to: '/entries/new', key: 'move', icon: PencilLine },
  { to: '/employers', key: 'employers', icon: Users },
  { to: '/summary', key: 'summaryNav', icon: CalendarDays },
  { to: '/settings', key: 'settings', icon: Settings },
] as const;

export function Layout() {
  const { mode, data, error } = useDiary();
  const { language } = useLanguage();
  const location = useLocation();
  const flash = (location.state ?? {}) as Flash;

  return <>
    <header className="sticky top-0 z-10 border-b bg-card/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-3xl items-center justify-between gap-3 px-4">
        <span className="flex items-center gap-2 text-lg font-extrabold text-primary">
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">₹</span>
          {t('brand')}
        </span>
        <LanguageSwitch />
      </div>
    </header>
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 pt-4 pb-28">
      {error && <Alert variant="destructive">{t(error)}</Alert>}
      {flash.notice && <Alert>{t(flash.notice)}</Alert>}
      {flash.reply && <ReplyBox key={location.key} text={flash.reply} language={language} />}
      {!mode ? <ConsentPage /> : data ? <Outlet /> : <p>{t('loading')}</p>}
    </main>
    {mode && <nav aria-label={t('navigation')}
      className="fixed inset-x-0 bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-3xl grid-cols-6 p-0 m-0 list-none">
        {links.map(({ to, key, icon: Icon }) => <li key={to}>
          <NavLink to={to} end={to === '/'} className={({ isActive }) => cn(
            'flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-center text-xs font-semibold leading-tight no-underline',
            isActive ? 'text-primary bg-accent' : 'text-muted-foreground')}>
            <Icon aria-hidden="true" className="size-6" />
            <span>{t(key)}</span>
          </NavLink>
        </li>)}
      </ul>
    </nav>}
  </>;
}
