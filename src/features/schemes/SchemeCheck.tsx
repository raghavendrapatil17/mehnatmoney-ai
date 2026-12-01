import { useState } from 'react';
import { ListChecks } from 'lucide-react';
import { schemeMatches, type SchemeAnswers } from '@core/advice';
import { Chip } from '@/components/diary';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

const questions = [['construction90', 'askConstruction'], ['income15k', 'askIncome'], ['epfoEsic', 'askEpfo'], ['taxPayer', 'askTax']] as const;
type YesNo = Partial<Record<(typeof questions)[number][0], boolean>>;

/** Item 11: a few yes/no questions → which schemes may fit. Answers stay on the phone; nothing is sent. */
export function SchemeCheck() {
  const [age, setAge] = useState('');
  const [answers, setAnswers] = useState<YesNo>({});
  const [result, setResult] = useState<ReturnType<typeof schemeMatches> | null>(null);
  const years = Number(age);
  const ready = /^\d{1,3}$/.test(age) && years >= 14 && years <= 100 && questions.every(([key]) => answers[key] !== undefined);
  return <section aria-labelledby="scheme-check" className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
    <div className="flex items-center gap-2"><ListChecks aria-hidden="true" className="size-5 text-primary" />
      <h2 id="scheme-check" className="m-0 text-xl font-bold">{t('schemeCheck')}</h2></div>
    <Label>{t('askAge')}<Input inputMode="numeric" maxLength={3} value={age} onChange={(event) => { setAge(event.target.value.replace(/\D/g, '')); setResult(null); }} /></Label>
    {questions.map(([key, label]) => <fieldset key={key} className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-1 font-semibold">{t(label)}</legend>
      <div className="grid grid-cols-2 gap-2">
        {([true, false] as const).map((value) => <button key={String(value)} type="button" aria-pressed={answers[key] === value}
          onClick={() => { setAnswers((current) => ({ ...current, [key]: value })); setResult(null); }}
          className={cn('min-h-12 rounded-xl border-2 font-semibold', answers[key] === value ? 'border-primary bg-secondary text-primary' : 'border-input bg-background')}>
          {t(value ? 'yes' : 'no')}</button>)}
      </div>
    </fieldset>)}
    <Button disabled={!ready} onClick={() => setResult(schemeMatches({ age: years, ...answers } as SchemeAnswers))}>{t('checkSchemes')}</Button>
    {result && <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {result.map((match) => <li key={match.key} className="flex items-center justify-between gap-2 rounded-xl bg-background p-3">
        <span className="font-semibold">{t(`scheme_${match.key}_name`)}</span>
        <Chip tone={match.status === 'likely' ? 'green' : 'marigold'} label={t(match.status === 'likely' ? 'schemeLikely' : 'schemeCheckOffice')} />
      </li>)}
    </ul>}
  </section>;
}
