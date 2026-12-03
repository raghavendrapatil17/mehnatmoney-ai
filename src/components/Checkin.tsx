import { useState } from 'react';
import { count } from '@/lib/usage';
import { Link, useNavigate } from 'react-router';
import { Check, Mic, Moon } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { noWorkReasons } from '@core/demoLedger';
import { Button } from '@/components/ui/button';
import type { DiaryData } from '@core/demoLedger';
import { checkinChoices, checkinDrafts } from '@core/draft';
import { formatMoney, type Language } from '@core/format';
import type { BatchState } from '@/features/entries/BatchPage';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

const key = (today: string) => 'checkin-done-' + today;
const hourInIndia = () => Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(new Date()));

/** Whether the evening check-in should show: from 5 pm, nothing recorded today, and not answered today. */
export function checkinDue(data: DiaryData, today: string) {
  if (hourInIndia() < 17) return false;
  try {
    if (localStorage.getItem(key(today)) === '1') return false;
  } catch {
    // Storage blocked: show it.
  }
  return !data.entries.some((entry) => entry.kind === 'work' && !entry.voided && entry.day === today) && !data.noWork?.some((item) => item.day === today);
}

/** Item 4: "Did you work today?" One tap per employer (like their last day), then the usual Confirm screen. */
export function CheckinCard({ data, today, language, onDone }: { data: DiaryData; today: string; language: Language; onDone: () => void }) {
  const navigate = useNavigate();
  const choices = checkinChoices(data.entries, data.employers, today);
  const [picked, setPicked] = useState(() => new Set(choices.map((entry) => entry.id)));
  const name = (id: string) => data.employers.find((employer) => employer.id === id)?.name ?? '';
  const { markNoWork, busy } = useDiary();
  const [asking, setAsking] = useState(false);
  const none = () => {
    try {
      localStorage.setItem(key(today), '1');
    } catch {
      // Hide for this visit only.
    }
    onDone();
  };

  return <section aria-labelledby="checkin-title" className="flex flex-col gap-3 rounded-2xl border-2 border-marigold bg-card p-4 shadow-sm">
    <h2 id="checkin-title" className="m-0 flex items-center gap-2 text-xl font-bold"><Moon aria-hidden="true" className="size-5 text-on-marigold-soft" />{t('checkinTitle')}</h2>
    <p className="m-0 text-[15px] text-muted-foreground">{t('checkinNote')}</p>
    {choices.length > 0 && <div className="flex flex-col gap-2">
      {choices.map((entry) => {
        const on = picked.has(entry.id);
        return <button key={entry.id} type="button" aria-pressed={on} onClick={() => setPicked((current) => {
          const next = new Set(current);
          if (on) next.delete(entry.id); else next.add(entry.id);
          return next;
        })} className={cn('flex min-h-14 items-center gap-3 rounded-xl border-2 px-3 text-left', on ? 'border-primary bg-secondary' : 'border-input bg-background')}>
          <span className={cn('grid size-6 place-items-center rounded-md border-2', on ? 'border-primary bg-primary text-white' : 'border-input')}>
            {on && <Check className="size-4" strokeWidth={3} />}</span>
          <span className="flex-1 font-semibold">{name(entry.employerId)}</span>
          <span className="text-sm text-muted-foreground">{t(entry.work!.attendance)} · {formatMoney(entry.work!.rate, language)}</span>
        </button>;
      })}
      <Button size="lg" disabled={!picked.size} onClick={() => {
        const drafts = checkinDrafts(choices.filter((entry) => picked.has(entry.id)), data.entries, data.employers, today, () => crypto.randomUUID());
        if (drafts.length) count('checkin_used');
        if (drafts.length) navigate('/entries/batch', { state: { drafts } satisfies BatchState });
      }}>{t('review')}</Button>
    </div>}
    <div className="grid grid-cols-2 gap-2">
      <Button asChild variant="mic"><Link to="/voice"><Mic />{t('speakEntry')}</Link></Button>
      <Button variant="outline" onClick={() => setAsking(true)}>{t('checkinNone')}</Button>
    </div>
    {asking && <div className="flex flex-col gap-2">
      <p className="m-0 font-semibold">{t('noWorkReason')}</p>
      <div className="grid grid-cols-2 gap-2">
        {noWorkReasons.map((reason) => <Button key={reason} variant="outline" disabled={busy}
          onClick={() => void markNoWork(today, reason).then((saved) => { if (saved) none(); })}>
          {t('noWork' + reason[0].toUpperCase() + reason.slice(1))}</Button>)}
      </div>
    </div>}
  </section>;
}
