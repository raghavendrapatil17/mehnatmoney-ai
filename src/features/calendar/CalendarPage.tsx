import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { EntryState } from '@/features/entries/EntryPage';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Stat } from '@/components/diary';
import { NativeSelect } from '@/components/ui/native-select';
import { Label } from '@/components/ui/label';
import { todayInKolkata } from '@core/demoLedger';
import { formatMoney, formatMonth, locale, shiftMonth } from '@core/format';
import { workCalendar } from '@core/money';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

const cellTone = {
  full: 'bg-primary text-white',
  half: 'bg-marigold text-foreground',
  absent: 'bg-muted text-muted-foreground line-through',
} as const;

/** A month at a glance: full, half and absent days, days still unpaid, and days money came in. */
export function CalendarPage() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const today = todayInKolkata();
  const latest = data?.entries.filter((entry) => entry.kind === 'work' && !entry.voided)
    .reduce((max, entry) => entry.day.slice(0, 7) > max ? entry.day.slice(0, 7) : max, '') || today.slice(0, 7);
  const [month, setMonth] = useState(latest);
  const [employerId, setEmployerId] = useState('');
  const navigate = useNavigate();
  if (!data) return <p>{t('loading')}</p>;

  const days = workCalendar(data, month, employerId || undefined);
  const lead = (new Date(month + '-01T00:00:00Z').getUTCDay() + 6) % 7; // weeks start on Monday
  const weekdays = Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(locale(language), { weekday: 'narrow', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2026, 10, 2 + index))));
  const worked = days.filter((day) => day.attendance === 'full' || day.attendance === 'half');
  const unpaid = days.filter((day) => day.unpaid).length;

  return <>
    <h1 className="m-0 text-2xl font-bold">{t('calendar')}</h1>
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm max-[300px]:p-1.5">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label={t('previousMonth')} onClick={() => setMonth(shiftMonth(month, -1))}
          className="grid size-12 place-items-center rounded-full bg-secondary text-primary"><ChevronLeft aria-hidden="true" /></button>
        <p className="m-0 text-xl font-bold" aria-live="polite">{formatMonth(month, language)}</p>
        <button type="button" aria-label={t('nextMonth')} disabled={month >= today.slice(0, 7)} onClick={() => setMonth(shiftMonth(month, 1))}
          className="grid size-12 place-items-center rounded-full bg-secondary text-primary disabled:opacity-40"><ChevronRight aria-hidden="true" /></button>
      </div>
      <div role="list" aria-label={formatMonth(month, language)} className="grid grid-cols-7 gap-1.5 text-center max-[300px]:gap-0.5">
        {weekdays.map((name, index) => <span key={index} aria-hidden="true" className="text-xs font-bold text-muted-foreground">{name}</span>)}
        {Array.from({ length: lead }, (_, index) => <span key={'lead' + index} />)}
        {days.map((day) => {
          const label = [String(Number(day.day.slice(8))), day.attendance ? t(day.attendance) : day.noWork ? t('noWork') + ' · ' + t('noWork' + day.noWork[0].toUpperCase() + day.noWork.slice(1)) : t('notRecorded'),
            day.unpaid ? t('unpaidDay') : '', day.paid ? t('paidDay') : ''].filter(Boolean).join(', ');
          // Tapping a day opens the entry form for that date; it is still reviewed and confirmed.
          return <button key={day.day} type="button" role="listitem" aria-label={label} title={label} disabled={day.day > today}
            onClick={() => navigate('/entries/new', { state: { prefill: { day: day.day, employerId: employerId || undefined } } satisfies EntryState })}
            className={cn('relative grid aspect-square place-items-center rounded-lg text-[15px] font-bold disabled:opacity-40',
              day.attendance ? cellTone[day.attendance] : 'bg-background text-foreground/70',
              day.day === today && 'ring-2 ring-brand ring-offset-1')}>
            {Number(day.day.slice(8))}
            {day.unpaid && <span aria-hidden="true" className="absolute top-1 right-1 size-2 rounded-full bg-brand ring-1 ring-white" />}
            {day.paid && <span aria-hidden="true" className="absolute bottom-0.5 text-[10px] leading-none">₹</span>}
            {!day.attendance && day.noWork && <span aria-hidden="true" className="absolute bottom-0.5 text-[11px] leading-none">{({ rain: '🌧', festival: '🎉', sick: '🤒', none: '—' })[day.noWork]}</span>}
          </button>;
        })}
      </div>
      <p className="m-0 text-sm text-muted-foreground">{t('calendarTap')}</p>
      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-sm">
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-3.5 rounded bg-primary" />{t('full')}</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-3.5 rounded bg-marigold" />{t('half')}</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-3.5 rounded bg-muted" />{t('absent')}</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />{t('unpaidDay')}</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="font-bold">₹</span>{t('paidDay')}</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true">🌧 🎉 🤒</span>{t('noWork')}</li>
      </ul>
    </section>
    <div className="flex gap-2.5">
      <Stat label={t('daysWorked')} value={worked.length} />
      <Stat label={t('earnedAmount')} value={formatMoney(days.reduce((sum, day) => sum + day.earned, 0), language)} />
      <Stat label={t('unpaidDay')} value={unpaid} />
    </div>
    <Label>{t('employer')}
      <NativeSelect value={employerId} onChange={(event) => setEmployerId(event.target.value)}>
        <option value="">{t('allEmployers')}</option>
        {data.employers.filter((employer) => !employer.archived).map((employer) =>
          <option key={employer.id} value={employer.id}>{employer.name}</option>)}
      </NativeSelect>
    </Label>
  </>;
}
