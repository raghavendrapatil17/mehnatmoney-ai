import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Share2 } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { Chip } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDay } from '@core/dates';
import type { Employer } from '@core/demoLedger';
import type { Language } from '@core/format';
import { whatsappLink } from '@core/share';
import { createEmployerCheck, loadEmployerChecks } from '@/lib/supabaseDiary';
import { t } from '@/locales/i18n';

/** The link the employer opens; the web app serves it without login. */
export const confirmLink = (token: string) => (import.meta.env.VITE_PUBLIC_URL?.trim() || location.origin) + '/confirm/' + token;

/**
 * Item 1: ask an employer to confirm the days and amounts for chosen dates. The employer's answer is kept next to a
 * frozen copy and never changes the worker's records.
 */
export function AskConfirm({ employer, language, today, defaultFrom }: { employer: Employer; language: Language; today: string; defaultFrom: string }) {
  const { mode, data } = useDiary();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(today);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const checks = useQuery({ queryKey: ['checks', employer.id], queryFn: () => loadEmployerChecks(employer.id), enabled: mode === 'connected' });
  if (mode !== 'connected') return null;

  async function make() {
    setWorking(true);
    setFailed(false);
    try {
      const token = await createEmployerCheck(employer.id, from, to);
      const text = t('checkShareText', { employer: employer.name, from: formatDay(from, language, today), to: formatDay(to, language, today),
        link: confirmLink(token) });
      window.open(whatsappLink(text), '_blank', 'noreferrer');
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['checks', employer.id] });
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  }

  return <section className="flex flex-col gap-3">
    {open ? <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
      <h2 className="m-0 text-lg font-bold">{t('askConfirm')}</h2>
      <p className="m-0 text-[15px]">{t('askConfirmNote', { employer: employer.name })}</p>
      <div className="grid grid-cols-2 gap-2">
        <Label>{t('fromDate')}<Input type="date" max={to} value={from} onChange={(event) => setFrom(event.target.value)} /></Label>
        <Label>{t('toDate')}<Input type="date" min={from} max={today} value={to} onChange={(event) => setTo(event.target.value)} /></Label>
      </div>
      {failed && <Alert variant="destructive">{t('checkFailed')}</Alert>}
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Button variant="outline" onClick={() => setOpen(false)}>{t('cancel')}</Button>
        <Button variant="whatsapp" disabled={working || !from || !to || from > to || !data} onClick={() => void make()}><Share2 />{t('checkMake')}</Button>
      </div>
    </div> : <Button variant="quick" onClick={() => setOpen(true)}><BadgeCheck />{t('askConfirm')}</Button>}
    {Boolean(checks.data?.length) && <div className="flex flex-col gap-2">
      <h3 className="m-0 text-base font-bold">{t('checksTitle')}</h3>
      {checks.data!.slice(0, 5).map((check) => <div key={check.id} className="flex flex-col gap-1 rounded-xl border bg-card p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{formatDay(check.from, language, today)} – {formatDay(check.to, language, today)}</span>
          <Chip tone={check.answer === 'correct' ? 'settled' : check.answer === 'not_correct' ? 'red' : 'grey'}
            label={t(check.answer === 'correct' ? 'checkCorrect' : check.answer === 'not_correct' ? 'checkNotCorrect' : 'checkWaiting')} />
        </div>
        {check.note && <p className="m-0 text-sm">“{check.note}”</p>}
        <span className="text-xs text-muted-foreground">{t('checkSent', { date: formatDay(check.createdAt.slice(0, 10), language, today) })}</span>
      </div>)}
    </div>}
  </section>;
}
