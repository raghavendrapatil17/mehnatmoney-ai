import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ArrowDownLeft, ArrowUpRight, Banknote, HandCoins, ShoppingBasket, Volume2 } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { AmountRow, Chip, ConfirmActions, type Flash } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { useSnackbar } from '@/components/Snackbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { todayInKolkata } from '@core/demoLedger';
import { formatDay } from '@core/dates';
import { formatMoney } from '@core/format';
import { buildLoan, loanBalances, partyKey, totalOwed, type LoanFields } from '@core/loans';
import type { EntryDraft } from '@/lib/supabaseDiary';
import { speak } from '@/lib/speech';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates';
import { VoiceAnswer } from '@/features/entries/EntryPage';

export type LoanState = { voice?: LoanFields; repay?: boolean; party?: string };

const newId = () => crypto.randomUUID();

/** Udhaar taken from a person or shop, and paid back; always confirmed before saving (rule 3). Never an employer's money. */
export function LoanPage() {
  const { data, busy, saveEntry } = useDiary();
  const snackbar = useSnackbar();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const state = useLocation().state as LoanState | null;
  const spoken = state?.voice;
  const today = todayInKolkata();
  const yesterday = diaryDate('yesterday', today)!;
  const [repay, setRepay] = useState(spoken?.repay ?? state?.repay ?? false);
  const [party, setParty] = useState(spoken?.party ?? state?.party ?? '');
  const [goods, setGoods] = useState(spoken?.goods ?? false);
  const [amount, setAmount] = useState(spoken?.amount ?? '');
  const [day, setDay] = useState(spoken?.day ?? today);
  const [problem, setProblem] = useState<'invalid' | 'name' | null>(null);
  const [draft, setDraft] = useState<EntryDraft | null>(() => {
    if (!spoken?.amount || !spoken.party) return null;
    const built = buildLoan({ ...spoken, today, voice: true, newId });
    return typeof built === 'string' ? null : built;
  });
  if (!data) return <p>{t('loading')}</p>;
  const money = (paise: number) => formatMoney(paise, language);
  const balances = loanBalances(data.entries);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const built = buildLoan({ party, amount, day, repay, goods, today, voice: Boolean(spoken), newId });
    setProblem(typeof built === 'string' ? built : null);
    if (typeof built !== 'string') setDraft(built);
  }

  const owedTo = (name: string) => balances.find((line) => partyKey(line.party) === partyKey(name))?.owed ?? 0;

  async function confirm() {
    if (!draft?.party) return;
    const saved = await saveEntry(draft);
    if (!saved) return;
    const left = loanBalances(saved.entries).find((line) => partyKey(line.party) === partyKey(draft.party!))?.owed ?? 0;
    const reply = t('replyLoan', { name: draft.party, amount: money(Math.max(left, 0)) });
    speak(reply, language);
    navigate('/', { state: { reply } satisfies Flash });
    snackbar.show(t('entrySaved'), { label: t('undoAction'), onClick: () => navigate('/', { state: { undo: true } }) });
  }

  if (draft?.party) {
    const taking = draft.kind === 'borrow';
    const after = owedTo(draft.party) + (taking ? draft.amount : -draft.amount);
    const label = t(draft.goods ? 'borrowGoods' : draft.kind);
    const facts = [label, draft.party, money(draft.amount), formatDay(draft.day, language)];
    return <section aria-labelledby="loan-confirm" className="flex flex-col gap-4">
      <h1 id="loan-confirm" className="m-0 text-2xl font-bold">{t('reviewEntry')}</h1>
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className={cn('grid size-13 shrink-0 place-items-center rounded-2xl', taking ? 'bg-marigold-soft text-on-marigold-soft' : 'bg-settled-soft text-[#05603A]')}>
            {taking ? <ArrowDownLeft className="size-6" /> : <ArrowUpRight className="size-6" />}</span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-xl font-bold [overflow-wrap:anywhere]">{draft.party}</span>
            <span className="text-[15px] text-muted-foreground">{formatDay(draft.day, language)}</span>
          </div>
          <Chip tone={taking ? 'marigold' : 'settled'} label={label} />
        </div>
        <div className="rounded-xl bg-background px-4">
          <AmountRow label={t('loanAmount').replace(' (₹)', '')} value={money(draft.amount)} />
          <AmountRow last strong label={t('loanOwedAfter', { name: draft.party })} value={money(Math.max(after, 0))} />
        </div>
        {draft.goods && <p className="m-0 text-[15px] text-muted-foreground">{t('loanGoodsNote')}</p>}
      </div>
      {draft.source === 'voice' && <VoiceAnswer language={language} busy={busy} onAnswer={(answer) => {
        if (answer === 'yes') void confirm();
        else if (answer === 'no') navigate('/');
        else setDraft(null);
      }} />}
      <ConfirmActions busy={busy} onConfirm={() => void confirm()} onEdit={() => setDraft(null)} onCancel={() => navigate('/')} />
      <Button variant="ghost" className="text-primary" onClick={() => speak(facts.join('. '), language)}><Volume2 />{t('read')}</Button>
      <p className="m-0 text-center text-sm text-muted-foreground">{t('nothingSavedYet')}</p>
    </section>;
  }

  return <section aria-labelledby="loan-title" className="flex flex-col gap-4">
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><HandCoins className="size-6" /></span>
      <div className="min-w-0">
        <h1 id="loan-title" className="m-0 text-2xl font-bold">{t('loansTitle')}</h1>
        <p className="m-0 text-sm text-muted-foreground">{t('loansHint')}</p>
      </div>
    </div>
    <form className="flex flex-col gap-5" onSubmit={review} noValidate>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('loansTitle')}>
        {([false, true] as const).map((value) => <button key={String(value)} type="button" aria-pressed={repay === value} onClick={() => setRepay(value)}
          className={cn('flex min-h-16 min-w-0 items-center justify-center gap-2 rounded-xl border-2 px-2 text-center font-semibold [overflow-wrap:anywhere]',
            repay === value ? 'border-primary bg-secondary text-primary' : 'border-input bg-card')}>
          {value ? <ArrowUpRight aria-hidden="true" className="size-5 shrink-0" /> : <ArrowDownLeft aria-hidden="true" className="size-5 shrink-0" />}
          {t(value ? 'repay' : 'borrow')}
        </button>)}
      </div>
      {!repay && <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-lg font-semibold">{t('loanTakenAs')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {([false, true] as const).map((value) => <button key={String(value)} type="button" aria-pressed={goods === value} onClick={() => setGoods(value)}
            className={cn('flex min-h-14 min-w-0 items-center justify-center gap-2 rounded-xl border-2 px-2 text-center font-semibold [overflow-wrap:anywhere]',
              goods === value ? 'border-primary bg-secondary text-primary' : 'border-input bg-card')}>
            {value ? <ShoppingBasket aria-hidden="true" className="size-5 shrink-0" /> : <Banknote aria-hidden="true" className="size-5 shrink-0" />}
            {t(value ? 'loanGoods' : 'loanCash')}
          </button>)}
        </div>
        {goods && <p className="m-0 mt-2 text-sm text-muted-foreground">{t('loanGoodsNote')}</p>}
      </fieldset>}
      <Label>{t('loanWho')}
        <Input required autoComplete="off" maxLength={80} className="text-lg" value={party} onChange={(event) => setParty(event.target.value)} />
      </Label>
      {balances.length > 0 && <div className="flex flex-wrap gap-2">
        {balances.slice(0, 6).map((line) => <button key={line.party} type="button" aria-pressed={partyKey(party) === partyKey(line.party)}
          onClick={() => setParty(line.party)}
          className={cn('min-h-11 max-w-full rounded-full border-2 px-4 font-semibold [overflow-wrap:anywhere]',
            partyKey(party) === partyKey(line.party) ? 'border-primary bg-secondary text-primary' : 'border-input bg-card')}>{line.party}</button>)}
      </div>}
      <Label>{t('loanAmount')}
        <Input required inputMode="decimal" className="tabular text-2xl font-bold" value={amount} onChange={(event) => setAmount(event.target.value)} />
      </Label>
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-lg font-semibold">{t('date')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {[today, yesterday].map((value) => <button key={value} type="button" aria-pressed={day === value} onClick={() => setDay(value)}
            className={cn('min-h-12 rounded-xl border-2 font-semibold', day === value ? 'border-primary bg-secondary text-primary' : 'border-input bg-card')}>
            {formatDay(value, language, today)}
          </button>)}
          <Input type="date" aria-label={t('otherDate')} max={today} value={day} onChange={(event) => setDay(event.target.value)} className="text-base" />
        </div>
      </fieldset>
      {problem && <Alert variant="destructive">{t(problem === 'name' ? 'nameInvalid' : 'invalid')}</Alert>}
      <Button type="submit" size="lg">{t('review')}</Button>
    </form>

    <section aria-labelledby="loan-balances" className="flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-sm">
      <h2 id="loan-balances" className="m-0 text-lg font-bold">{t('loanBalancesTitle')}</h2>
      {!balances.length ? <p className="m-0 text-muted-foreground">{t('loanNone')}</p> : <>
        <p className="m-0 font-semibold">{t('loanTotal', { amount: money(totalOwed(data.entries)) })}</p>
        <ul className="m-0 flex list-none flex-col p-0">
          {balances.map((line) => <li key={line.party} className="flex items-center gap-3 border-b py-2.5 last:border-0">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold [overflow-wrap:anywhere]">{line.party}</span>
              <span className="text-sm text-muted-foreground">{formatDay(line.last, language, today)}</span>
            </span>
            <span className={cn('tabular text-right font-bold', line.owed <= 0 && 'text-settled')}>
              {line.owed > 0 ? t('loanOwes', { amount: money(line.owed) }) : line.owed === 0 ? t('loanPaidOff') : t('loanPaidExtra', { amount: money(-line.owed) })}
            </span>
          </li>)}
        </ul>
      </>}
      <p className="m-0 text-sm text-muted-foreground">{t('loanNote')}</p>
    </section>
  </section>;
}
