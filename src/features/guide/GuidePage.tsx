import { Link } from 'react-router';
import {
  AlarmClock, BookOpenText, CalendarDays, FileText, Landmark, Lock, Mic, PencilLine, PiggyBank, Scale, ShieldCheck, Users, Volume2,
  Wallet, type LucideIcon,
} from 'lucide-react';
import { useLanguage } from '@/app/language';
import { speak } from '@/lib/speech';
import { t } from '@/locales/i18n';

/** Every feature, what it does, and where to try it. */
export const features: { key: string; icon: LucideIcon; to: string; tone: string }[] = [
  { key: 'voice', icon: Mic, to: '/voice', tone: 'bg-marigold-soft text-on-marigold-soft' },
  { key: 'manual', icon: PencilLine, to: '/entries/new', tone: 'bg-secondary text-primary' },
  { key: 'employers', icon: Users, to: '/employers', tone: 'bg-secondary text-primary' },
  { key: 'money', icon: Wallet, to: '/money', tone: 'bg-brand-soft text-brand' },
  { key: 'goal', icon: PiggyBank, to: '/settings#goal', tone: 'bg-marigold-soft text-on-marigold-soft' },
  { key: 'calendar', icon: CalendarDays, to: '/calendar', tone: 'bg-secondary text-primary' },
  { key: 'summary', icon: BookOpenText, to: '/summary', tone: 'bg-secondary text-primary' },
  { key: 'compare', icon: Scale, to: '/compare', tone: 'bg-secondary text-primary' },
  { key: 'statement', icon: FileText, to: '/employers', tone: 'bg-secondary text-primary' },
  { key: 'unpaid', icon: AlarmClock, to: '/', tone: 'bg-brand-soft text-brand' },
  { key: 'week', icon: Volume2, to: '/', tone: 'bg-marigold-soft text-on-marigold-soft' },
  { key: 'schemes', icon: Landmark, to: '/schemes', tone: 'bg-secondary text-primary' },
  { key: 'lock', icon: Lock, to: '/settings', tone: 'bg-secondary text-primary' },
  // No 'offline' card on the web: here a save needs internet (the Android app keeps entries on the phone).
  { key: 'privacy', icon: ShieldCheck, to: '/privacy', tone: 'bg-secondary text-primary' },
];

export function GuidePage() {
  const { language } = useLanguage();
  return <>
    <h1 className="m-0 text-2xl font-bold">{t('featureGuide')}</h1>
    <p className="m-0 text-muted-foreground">{t('featureGuideIntro')}</p>
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {features.map(({ key, icon: Icon, to, tone }) => <li key={key} className="flex gap-3 rounded-2xl border bg-card p-4">
        <span aria-hidden="true" className={'grid size-11 shrink-0 place-items-center rounded-xl ' + tone}><Icon className="size-5" /></span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="m-0 text-lg font-bold">{t(`f_${key}_title`)}</h2>
          <p className="m-0 leading-relaxed text-foreground/85">{t(`f_${key}_text`)}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link to={to} className="font-bold text-primary no-underline">{t('tryIt')} →</Link>
            <button type="button" className="flex items-center gap-1 text-sm font-semibold text-muted-foreground"
              onClick={() => speak(t(`f_${key}_title`) + '. ' + t(`f_${key}_text`), language)}>
              <Volume2 aria-hidden="true" className="size-4" />{t('read')}</button>
          </div>
        </div>
      </li>)}
    </ul>
  </>;
}
