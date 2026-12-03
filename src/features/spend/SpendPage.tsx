import { useState, type FormEvent } from 'react';
import { count } from '@/lib/usage';
import { useLocation, useNavigate } from 'react-router';
import { Volume2, Wallet } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { AmountRow, Chip, ConfirmActions, type Flash } from '@/components/diary';
import { categoryStyle } from '@/components/categories';
import { Alert } from '@/components/ui/alert';
import { useSnackbar } from '@/components/Snackbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { expenseCategories, todayInKolkata, type ExpenseCategory } from '@core/demoLedger';
import { formatDay } from '@core/dates';
import { formatMoney } from '@core/format';
import { buildSpend, cashInHand, type SpendFields } from '@core/money';
import { cashReply } from '@core/reply';
import type { EntryDraft } from '@/lib/supabaseDiary';
import { speak } from '@/lib/speech';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates';
import { VoiceAnswer } from '@/features/entries/EntryPage';

export type SpendState = { voice?: SpendFields; income?: boolean };

const newId = () => crypto.randomUUID();

/** The worker's own spending: what it was for and how much, always confirmed before saving (rule 3). */
export function SpendPage() {
  const { data, busy, saveEntry } = useDiary();
  const snackbar = useSnackbar();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const state = useLocation().state as SpendState | null;
  const spoken = state?.voice;
  // Money added (savings, family, cash in hand) uses the same form and confirm screen as spending.
  const income = Boolean(state?.income || spoken?.income);
  const today = todayInKolkata();
  const yesterday = diaryDate('yesterday', today)!;
  const [category, setCategory] = useState<ExpenseCategory | ''>(spoken?.category ?? '');
  const [amount, setAmount] = useState(spoken?.amount ?? '');
  const [day, setDay] = useState(spoken?.day ?? today);
  const [invalid, setInvalid] = useState(false);
  const [draft, setDraft] = useState<EntryDraft | null>(() => {
    if (!spoken?.amount) return null;
    const built = buildSpend({ ...spoken, income, today, voice: true, newId });
    return built === 'invalid' ? null : built;
  });
  if (!data) return <p>{t('loading')}</p>;
  const money = (paise: number) => formatMoney(paise, language);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const built = buildSpend({ amount, category, day, income, today, voice: Boolean(spoken), newId });
    setInvalid(built === 'invalid');
    if (built !== 'invalid') setDraft(built);
  }

  async function confirm() {
    if (!draft) return;
    const saved = await saveEntry(draft);
    if (!saved) return;
    count(income ? 'money_added' : 'spend_added');
    const reply = t('replySaved') + ' ' + cashReply(language, cashInHand(saved.entries));
    speak(reply, language);
    navigate('/', { state: { reply } satisfies Flash });
    snackbar.show(t('entrySaved'), { label: t('undoAction'), onClick: () => navigate('/', { state: { undo: true } }) });
  }

  if (draft) {
    const style = categoryStyle[draft.category ?? 'other'];
    const after = cashInHand(data.entries).inHand + (income ? draft.amount : -draft.amount);
    const facts = [t(income ? 'income' : 'expense'), t('cat_' + (draft.category ?? 'other')), money(draft.amount), formatDay(draft.day, language)];
    return <section aria-labelledby="spend-confirm" className="flex flex-col gap-4">
      <h1 id="spend-confirm" className="m-0 text-2xl font-bold">{t('reviewEntry')}</h1>
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className={cn('grid size-13 shrink-0 place-items-center rounded-2xl', style.tone)}>
            <style.icon className="size-6" /></span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-xl font-bold">{t('cat_' + (draft.category ?? 'other'))}</span>
            <span className="text-[15px] text-muted-foreground">{formatDay(draft.day, language)}</span>
          </div>
          <Chip tone={income ? 'settled' : 'red'} label={t(income ? 'income' : 'expense')} />
        </div>
        <div className="rounded-xl bg-background px-4">
          <AmountRow label={t(income ? 'incomeAmount' : 'spendAmount').replace(' (₹)', '')} value={(income ? '+ ' : '') + money(draft.amount)} minus={!income} />
          <AmountRow last strong label={t('inHandAfter')} value={(after < 0 ? '−' : '') + money(Math.abs(after))} />
        </div>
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

  return <section aria-labelledby="spend-title" className="flex flex-col gap-4">
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand"><Wallet className="size-6" /></span>
      <div>
        <h1 id="spend-title" className="m-0 text-2xl font-bold">{t(income ? 'addMoney' : 'spendTitle')}</h1>
        <p className="m-0 text-sm text-muted-foreground">{t(income ? 'addMoneyHint' : 'spendHint')}</p>
      </div>
    </div>
    <form className="flex flex-col gap-5" onSubmit={review} noValidate>
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-lg font-semibold">{t(income ? 'addMoney' : 'spendWhat')}</legend>
        <div className="grid grid-cols-4 gap-2">
          {(income ? (['family', 'other'] as const) : expenseCategories).map((item) => {
            const style = categoryStyle[item];
            return <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}
              className={cn('flex min-h-22 flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 py-2 text-center text-[13px] leading-tight font-semibold transition',
                category === item ? 'border-primary bg-secondary' : 'border-transparent bg-card shadow-sm')}>
              <span aria-hidden="true" className={cn('grid size-10 place-items-center rounded-full', style.tone)}><style.icon className="size-5" /></span>
              {income ? t(item === 'family' ? 'incomeFamily' : 'incomeOther') : t('cat_' + item)}
            </button>;
          })}
        </div>
      </fieldset>
      <Label>{t(income ? 'incomeAmount' : 'spendAmount')}
        <Input required inputMode="decimal" className="tabular text-2xl font-bold" value={amount}
          onChange={(event) => setAmount(event.target.value)} />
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
      {invalid && <Alert variant="destructive">{t('invalid')}</Alert>}
      <Button type="submit" size="lg">{t('review')}</Button>
    </form>
  </section>;
}
