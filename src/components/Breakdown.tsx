import { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import type { DiaryData } from '@core/demoLedger';
import { formatMoney, type Language } from '@core/format';
import { balanceBreakdown } from '@core/money';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

/** "Why is ₹300 pending?": the work, payments, advances and cuts behind one employer's balance. */
export function Breakdown({ data, employerId, language }: { data: DiaryData; employerId: string; language: Language }) {
  const [open, setOpen] = useState(false);
  const parts = balanceBreakdown(data, employerId);
  if (!parts.balance && !parts.earned) return null;
  const money = (paise: number) => formatMoney(paise, language);
  const question = parts.advanceHeld
    ? t('whyAdvance', { amount: money(parts.advanceHeld) }) : t('whyPending', { amount: money(parts.pending) });
  const rows: [string, number, '+' | '−'][] = [
    ...(parts.opening ? [[t('bdOpening'), parts.opening, '+'] as [string, number, '+']] : []),
    [t('bdEarned', { count: parts.workDays }), parts.earned, '+'],
    [t('bdPaid', { count: parts.payments }), parts.paid, '−'],
    ...(parts.advances ? [[t('bdAdvance', { count: parts.advanceCount }), parts.advances, '−'] as [string, number, '−']] : []),
    ...(parts.deducted ? [[t('bdDeducted', { count: parts.deductions }), parts.deducted, '−'] as [string, number, '−']] : []),
  ];
  return <section className="flex flex-col gap-2">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
      className="flex min-h-12 items-center gap-2 rounded-xl border bg-card px-4 text-left font-semibold text-primary">
      <HelpCircle aria-hidden="true" className="size-5 shrink-0" />{question}
    </button>
    {open && <dl className="m-0 flex flex-col rounded-2xl border bg-card px-4 shadow-sm">
      {rows.map(([label, value, sign]) => <div key={label} className="flex min-h-12 items-center justify-between gap-3 border-b py-2">
        <dt className="text-foreground/80">{label}</dt>
        <dd className={cn('tabular m-0 text-lg font-bold', sign === '−' && 'text-destructive')}>{sign} {money(value)}</dd>
      </div>)}
      <div className="flex min-h-13 items-center justify-between gap-3 py-2">
        <dt className="font-bold text-primary">{t(parts.advanceHeld ? 'bdHeld' : 'bdPending')}</dt>
        <dd className="tabular m-0 text-2xl font-bold text-primary">= {money(parts.advanceHeld || parts.pending)}</dd>
      </div>
    </dl>}
  </section>;
}
