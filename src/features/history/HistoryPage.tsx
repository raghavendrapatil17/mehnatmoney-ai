import { useState } from 'react';
import { Search } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Chip } from '@/components/diary';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { todayInKolkata, type EntryKind } from '@core/demoLedger';
import { formatDay } from '@core/dates';
import { formatMoney } from '@core/format';
import { filterHistory, type HistoryFilter } from '@core/money';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

const kinds: EntryKind[] = ['work', 'payment', 'advance', 'deduction', 'statement', 'expense', 'income', 'borrow', 'repay'];

/** Searchable history: by employer, type, dates and name or amount. Read only; cancelling stays on the employer page. */
export function HistoryPage() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const [filter, setFilter] = useState<HistoryFilter>({});
  if (!data) return <p>{t('loading')}</p>;
  const today = todayInKolkata();
  const set = (change: Partial<HistoryFilter>) => setFilter((current) => ({ ...current, ...change }));
  const result = filterHistory(data, filter);
  const name = (id: string) => data.employers.find((employer) => employer.id === id)?.name;
  const shown = result.entries.slice(0, 200);

  return <section aria-labelledby="history-title" className="flex flex-col gap-4">
    <h1 id="history-title" className="m-0 text-2xl font-bold">{t('historyTitle')}</h1>
    <label className="relative flex items-center">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 size-5 text-muted-foreground" />
      <Input type="search" aria-label={t('historySearch')} placeholder={t('historySearch')} value={filter.text ?? ''}
        onChange={(event) => set({ text: event.target.value })} className="pl-10 text-base" />
    </label>
    <div className="grid grid-cols-2 gap-2">
      <Label>{t('employer')}
        <NativeSelect value={filter.employerId ?? ''} onChange={(event) => set({ employerId: event.target.value || undefined })}>
          <option value="">{t('allEmployers')}</option>
          {data.employers.map((employer) => <option key={employer.id} value={employer.id}>{employer.name}</option>)}
        </NativeSelect>
      </Label>
      <Label>{t('type')}
        <NativeSelect value={filter.kind ?? ''} onChange={(event) => set({ kind: event.target.value as EntryKind | '' })}>
          <option value="">{t('allTypes')}</option>
          {kinds.map((kind) => <option key={kind} value={kind}>{t(kind)}</option>)}
        </NativeSelect>
      </Label>
      <Label>{t('fromDate')}<Input type="date" max={today} value={filter.from ?? ''} onChange={(event) => set({ from: event.target.value || undefined })} /></Label>
      <Label>{t('toDate')}<Input type="date" max={today} value={filter.to ?? ''} onChange={(event) => set({ to: event.target.value || undefined })} /></Label>
    </div>
    <label className="flex min-h-11 items-center gap-2 font-semibold">
      <input type="checkbox" className="size-5" checked={Boolean(filter.showCancelled)} onChange={(event) => set({ showCancelled: event.target.checked })} />
      {t('showCancelled')}
    </label>
    <div className="flex items-center justify-between gap-2">
      <p className="tabular m-0 font-semibold text-muted-foreground" aria-live="polite">
        {t('historyCount', { count: result.entries.length, amount: formatMoney(result.total, language) })}</p>
      {Object.values(filter).some(Boolean) && <Button variant="ghost" size="sm" onClick={() => setFilter({})}>{t('clearFilters')}</Button>}
    </div>
    {!shown.length ? <p className="m-0 rounded-2xl border border-dashed p-4 text-center text-muted-foreground">{t('historyEmpty')}</p>
      : <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {shown.map((entry) => <li key={entry.id} className={cn('flex items-center gap-3 rounded-xl border bg-card p-3', entry.voided && 'opacity-60')}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold">{entry.party ?? name(entry.employerId) ?? t('cat_' + (entry.category ?? 'other'))}</span>
            <span className="text-sm text-muted-foreground">{formatDay(entry.day, language, today)}</span>
          </span>
          <Chip tone={entry.voided ? 'grey' : entry.kind === 'work' ? 'green' : entry.kind === 'expense' || entry.kind === 'deduction' || entry.kind === 'repay' ? 'red' : 'marigold'}
            label={entry.voided ? t('cancelled') : t(entry.goods ? 'borrowGoods' : entry.kind)} />
          <span className={cn('tabular font-bold', entry.voided && 'line-through')}>{formatMoney(entry.amount, language)}</span>
        </li>)}
      </ul>}
  </section>;
}
