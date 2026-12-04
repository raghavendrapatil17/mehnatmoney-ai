import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { ChevronRight, UserPlus } from 'lucide-react';
import { Avatar, ConfirmActions, Facts, type Flash } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SayButton } from '@/components/SayButton';
import { Label } from '@/components/ui/label';
import { parsePaise, type Employer } from '@core/demoLedger';
import { formatMoney } from '@core/format';
import { wagePeriods, type WagePeriod } from '@core/wages';
import { looksLikeId } from '@core/privacy';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

/** PRD screen 5 (list) and R3: add an employer with an optional daily rate and old balance. */
export function EmployersPage() {
  const { data, busy, mode, saveEmployer } = useDiary();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const spokenName = (useLocation().state as { name?: string } | null)?.name ?? '';
  const [name, setName] = useState(spokenName);
  const [rate, setRate] = useState('');
  const [opening, setOpening] = useState('');
  const [period, setPeriod] = useState<WagePeriod>('day');
  const [draft, setDraft] = useState<Employer | null>(null);
  const [error, setError] = useState<'invalid' | 'employerExists' | 'idNotAllowed' | null>(null);
  if (!data) return <p>{t('loading')}</p>;
  const employers = data.employers.filter((employer) => !employer.archived);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = name.trim();
    const daily = parsePaise(rate || '0');
    const old = parsePaise(opening || '0');
    if (!clean || daily === null || old === null) return setError('invalid');
    if (looksLikeId(clean)) return setError('idNotAllowed');
    if (employers.some((employer) => employer.name.toLowerCase() === clean.toLowerCase())) return setError('employerExists');
    setError(null);
    setDraft({ id: crypto.randomUUID(), name: clean, rate: daily, opening: old, period });
  }

  async function confirm() {
    if (!draft) return;
    const saved = await saveEmployer(draft);
    if (saved) navigate(`/employers/${draft.id}`, { state: { notice: mode === 'connected' ? 'stored' : 'saved' } satisfies Flash });
  }

  return <>
    <h1 className="m-0 text-2xl font-bold">{t('employers')}</h1>
    {employers.length === 0 && <Card><p className="m-0">{t('emptyEmployers')}</p></Card>}
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {employers.map((employer) => {
        const balance = data.balances[employer.id] ?? { pending: 0, advance: 0 };
        return <li key={employer.id}>
          <Link to={`/employers/${employer.id}`}
            className="flex min-h-18 items-center gap-3 rounded-xl border bg-card p-4 text-foreground no-underline hover:bg-accent">
            <Avatar name={employer.name} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-lg font-bold">{employer.name}</span>
              <span className="tabular text-sm text-muted-foreground">{t('rate')} {formatMoney(employer.rate, language)}</span>
            </span>
            <span className="flex flex-col items-end">
              <span className="text-xs font-semibold text-muted-foreground">{t(balance.advance ? 'advanceHeld' : 'pending')}</span>
              <span className="tabular text-xl font-bold">{formatMoney(balance.advance || balance.pending, language)}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" />
          </Link>
        </li>;
      })}
    </ul>

    {draft ? <Card>
      <CardTitle>{t('reviewEmployer')}</CardTitle>
      <Facts items={[[t('name'), draft.name], [t('rate'), formatMoney(draft.rate, language)],
        [t('opening'), formatMoney(draft.opening, language)]]} />
      <ConfirmActions busy={busy} onConfirm={() => void confirm()} onEdit={() => setDraft(null)} />
    </Card> : <Card>
      <CardTitle>{t('addEmployer')}</CardTitle>
      <form className="flex flex-col gap-4" onSubmit={review}>
        <Label>{t('name')}<Input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></Label>
        <SayButton language={language} onText={setName} className="-mt-2" />
        <Label>{t('rate')}<Input inputMode="decimal" placeholder={t('optional')} value={rate} onChange={(event) => setRate(event.target.value)} /></Label>
        <Label>{t('opening')}<Input inputMode="decimal" placeholder={t('optional')} value={opening} onChange={(event) => setOpening(event.target.value)} /></Label>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 text-lg font-semibold">{t('wagePeriod')}</legend>
          <div className="grid grid-cols-3 gap-2">
            {wagePeriods.map((item) => <button key={item} type="button" aria-pressed={period === item} onClick={() => setPeriod(item)}
              className={cn('min-h-12 rounded-lg border-2 font-semibold', period === item ? 'border-primary bg-accent text-primary' : 'border-input')}>
              {t('period_' + item)}</button>)}
          </div>
        </fieldset>
        {error && <Alert variant="destructive">{t(error)}</Alert>}
        <Button type="submit"><UserPlus />{t('review')}</Button>
      </form>
    </Card>}
  </>;
}
