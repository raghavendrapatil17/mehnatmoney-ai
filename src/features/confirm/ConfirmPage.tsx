import { useState } from 'react';
import { useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { LanguageSwitch } from '@/app/LanguageSwitch';
import { useLanguage } from '@/app/language';
import { Logo } from '@/components/Logo';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatDay } from '@core/dates';
import { todayInKolkata } from '@core/demoLedger';
import { formatMoney } from '@core/format';
import { answerEmployerCheck, getEmployerCheck, supabase } from '@/lib/supabaseDiary';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

/**
 * The page an employer opens from the worker's link (no login). It shows only the frozen copy the worker chose to
 * share, and takes one answer: correct or not correct, with an optional note. Nothing here changes any record.
 */
export function ConfirmPage() {
  const { token = '' } = useParams();
  const { language } = useLanguage();
  const today = todayInKolkata();
  const check = useQuery({ queryKey: ['employer-check', token], queryFn: () => getEmployerCheck(token), enabled: Boolean(supabase), retry: 1 });
  const [choice, setChoice] = useState<'correct' | 'not_correct' | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState<'done' | 'already' | 'failed' | null>(null);
  const [sending, setSending] = useState(false);
  const money = (paise: number) => formatMoney(paise, language);
  const view = check.data;
  const worker = view?.worker_name || t('yourWorker');

  async function send() {
    if (!choice) return;
    setSending(true);
    try {
      setSent(await answerEmployerCheck(token, choice, note) ? 'done' : 'already');
    } catch {
      setSent('failed');
    } finally {
      setSending(false);
    }
  }

  return <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 bg-background px-5 py-6">
    <header className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2.5 font-bold text-primary"><Logo size={32} />{t('brand')}</span>
      <LanguageSwitch compact />
    </header>
    {check.isPending && supabase ? <p>{t('loading')}</p>
      : !view ? <Alert variant="destructive">{t('confirmExpired')}</Alert>
      : <>
        <h1 className="m-0 text-2xl font-bold">{t('confirmPageTitle', { worker })}</h1>
        <p className="m-0">{t('confirmPageIntro', { worker, employer: view.employer_name })}</p>
        <p className="m-0 font-semibold text-muted-foreground">
          {formatDay(view.period_from, language, today)} – {formatDay(view.period_to, language, today)}</p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {view.rows.map((row, index) => <li key={index} className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
            <span><b>{formatDay(row.date, language, today)}</b> · {t(row.kind)}{row.attendance ? ' · ' + t(row.attendance) : ''}</span>
            <span className={cn('tabular font-bold', row.kind !== 'work' && 'text-destructive')}>{row.kind === 'work' ? '' : '−'}{money(row.amount)}</span>
          </li>)}
        </ul>
        <dl className="m-0 grid grid-cols-2 gap-2 rounded-2xl bg-secondary p-4">
          <div><dt className="text-sm text-muted-foreground">{t('daysWorked')}</dt><dd className="m-0 text-lg font-bold">{view.days}</dd></div>
          <div><dt className="text-sm text-muted-foreground">{t('earnedAmount')}</dt><dd className="tabular m-0 text-lg font-bold">{money(view.earned_paise)}</dd></div>
          <div><dt className="text-sm text-muted-foreground">{t('received')}</dt><dd className="tabular m-0 text-lg font-bold">{money(view.paid_paise)}</dd></div>
          {view.deducted_paise > 0 && <div><dt className="text-sm text-muted-foreground">{t('deductions')}</dt>
            <dd className="tabular m-0 text-lg font-bold">{money(view.deducted_paise)}</dd></div>}
        </dl>
        {view.answer || sent === 'already' ? <Alert>{t('confirmAlready')}</Alert>
          : sent === 'done' ? <Alert>{t('confirmThanks', { worker })}</Alert>
          : <section className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <Button size="lg" variant={choice === 'correct' ? 'default' : 'outline'} aria-pressed={choice === 'correct'} onClick={() => setChoice('correct')}>
                <Check />{t('confirmCorrect')}</Button>
              <Button size="lg" variant={choice === 'not_correct' ? 'destructive' : 'outline'} aria-pressed={choice === 'not_correct'} onClick={() => setChoice('not_correct')}>
                <X />{t('confirmNotCorrect')}</Button>
            </div>
            {choice === 'not_correct' && <label className="flex flex-col gap-1 font-semibold">{t('confirmNote')}
              <textarea maxLength={300} rows={3} value={note} onChange={(event) => setNote(event.target.value)}
                className="rounded-xl border-2 border-input bg-card p-3 text-base font-normal" /></label>}
            {sent === 'failed' && <Alert variant="destructive">{t('connectFailed')}</Alert>}
            <Button size="lg" disabled={!choice || sending} onClick={() => void send()}>{t('confirmSend')}</Button>
          </section>}
        <p className="m-0 text-sm text-muted-foreground">{t('confirmPrivacy')}</p>
      </>}
  </main>;
}
