import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Info, Mic, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Button } from '@/components/ui/button';
import { RecoveryEnter } from '@/components/Recovery';
import { Checkbox } from '@/components/ui/checkbox';
import { Logo } from '@/components/Logo';
import { supabase } from '@/lib/supabaseDiary';
import { cn } from '@/lib/utils';
import { languageNames, languages, t } from '@/locales/i18n';

const promises: { icon: LucideIcon; title: string; text: string; tone: string }[] = [
  { icon: ShieldCheck, title: 'promiseOwnTitle', text: 'promiseOwnText', tone: 'bg-secondary text-primary' },
  { icon: Mic, title: 'promiseVoiceTitle', text: 'promiseVoiceText', tone: 'bg-marigold-soft text-on-marigold-soft' },
  { icon: Info, title: 'promiseLegalTitle', text: 'promiseLegalText', tone: 'bg-muted text-foreground/80' },
];

/** PRD screen 1: language and consent (R1). Nothing is saved before the worker agrees. */
export function ConsentPage() {
  const { busy, checking, connect, startDemo } = useDiary();
  const { language, setLanguage } = useLanguage();
  const navigate = useNavigate();
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [adult, setAdult] = useState(false);
  const agreed = agreedTerms && adult;
  const waiting = busy || checking;

  async function open(path: string) {
    if (await connect(language)) navigate(path);
  }

  return <>
    <section className="flex items-center gap-4 px-6 pt-10 pb-2">
      <Logo size={64} className="rounded-2xl shadow-md" />
      <div className="min-w-0">
        <h1 className="m-0 text-[30px] leading-tight font-bold text-primary">{t('brand')}</h1>
        <p className="m-0 text-base text-muted-foreground">{t('tagline')}</p>
      </div>
    </section>

    <div className="flex flex-col gap-5 px-5 pt-1">
      <div role="group" aria-label={t('chooseLanguage')} className="flex flex-col gap-2.5">
        <span className="text-sm font-bold text-muted-foreground">{t('chooseLanguage')}</span>
        <div className="grid grid-cols-3 gap-2">
          {languages.map((item) => <button key={item} type="button" lang={item} aria-pressed={item === language}
            onClick={() => setLanguage(item)}
            className={cn('h-14 rounded-xl border-2 text-base font-bold transition',
              item === language ? 'border-primary bg-secondary text-primary' : 'border-input bg-card text-foreground')}>
            {languageNames[item]}
          </button>)}
        </div>
      </div>

      <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
        {promises.map(({ icon: Icon, title, text, tone }) => <li key={title} className="flex items-start gap-3">
          <span aria-hidden="true" className={cn('grid size-10 shrink-0 place-items-center rounded-xl', tone)}><Icon className="size-5" /></span>
          <p className="m-0 text-base leading-relaxed"><strong>{t(title)}</strong> {t(text)}</p>
        </li>)}
      </ul>

      {supabase ? <>
        <label className={cn('flex min-h-15 cursor-pointer items-center gap-3 rounded-2xl border-2 bg-card px-4 py-3 text-lg font-semibold',
          agreedTerms ? 'border-primary' : 'border-input')}>
          <Checkbox checked={agreedTerms} disabled={waiting} onCheckedChange={(value) => setAgreedTerms(value === true)} />
          <span>{t('consentAgree')}</span>
        </label>
        {/* DPDP Act: a child's data needs a parent's consent, so the saved diary is for adults. */}
        <label className={cn('flex min-h-15 cursor-pointer items-center gap-3 rounded-2xl border-2 bg-card px-4 py-3 text-lg font-semibold',
          adult ? 'border-primary' : 'border-input')}>
          <Checkbox checked={adult} disabled={waiting} onCheckedChange={(value) => setAdult(value === true)} />
          <span>{t('consentAge')}</span>
        </label>
        <div className="flex flex-col gap-2.5">
          <Button size="lg" disabled={!agreed || waiting} onClick={() => void open('/')}>
            {t(waiting ? 'connecting' : 'connectDiary')}
          </Button>
          <Button variant="outline" disabled={!agreed || waiting} onClick={() => void open('/voice')}>
            <Mic />{t('voice')}
          </Button>
          {!agreed && <p className="m-0 text-center text-sm text-muted-foreground">{t('consentRequired')}</p>}
          <RecoveryEnter />
        </div>
      </> : <p className="m-0 rounded-xl bg-muted p-4">{t('connectionSetup')}</p>}

      <div className="flex flex-col gap-1 border-t pt-4">
        <Button variant="ghost" className="text-primary" disabled={waiting} onClick={() => { startDemo(); navigate('/'); }}>
          {t('start')}
        </Button>
        <p className="m-0 text-center text-sm text-muted-foreground">{t('demoNote')}</p>
      </div>
    </div>
  </>;
}
