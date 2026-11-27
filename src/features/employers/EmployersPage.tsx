import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { ConfirmActions, Facts, type Flash } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parsePaise, type Employer } from '@/lib/demoLedger';
import { formatMoney } from '@/lib/format';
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
  const [draft, setDraft] = useState<Employer | null>(null);
  const [error, setError] = useState<'invalid' | 'employerExists' | null>(null);
  if (!data) return <p>{t('loading')}</p>;
  const employers = data.employers.filter((employer) => !employer.archived);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = name.trim();
    const daily = parsePaise(rate || '0');
    const old = parsePaise(opening || '0');
    if (!clean || daily === null || old === null) return setError('invalid');
    if (employers.some((employer) => employer.name.toLowerCase() === clean.toLowerCase())) return setError('employerExists');
    setError(null);
    setDraft({ id: crypto.randomUUID(), name: clean, rate: daily, opening: old });
  }

  async function confirm() {
    if (!draft) return;
    const saved = await saveEmployer(draft);
    if (saved) navigate(`/employers/${draft.id}`, { state: { notice: mode === 'connected' ? 'stored' : 'saved' } satisfies Flash });
  }

  return <>
    <Card>
      <CardHeader><CardTitle as="h1">{t('employers')}</CardTitle></CardHeader>
      <CardContent>
        {employers.length === 0 && <p className="m-0">{t('emptyEmployers')}</p>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {employers.map((employer) => <li key={employer.id}>
            <Link to={`/employers/${employer.id}`}
              className="flex min-h-14 items-center justify-between gap-3 rounded-lg border px-4 font-semibold text-foreground no-underline hover:bg-accent">
              <span>{employer.name}</span><span>{formatMoney(employer.rate, language)}</span>
            </Link>
          </li>)}
        </ul>
      </CardContent>
    </Card>

    {draft ? <Card>
      <CardTitle>{t('reviewEmployer')}</CardTitle>
      <Facts items={[[t('name'), draft.name], [t('rate'), formatMoney(draft.rate, language)],
        [t('opening'), formatMoney(draft.opening, language)]]} />
      <ConfirmActions busy={busy} onConfirm={() => void confirm()} onEdit={() => setDraft(null)} />
    </Card> : <Card>
      <CardTitle>{t('addEmployer')}</CardTitle>
      <form className="flex flex-col gap-4" onSubmit={review}>
        <Label>{t('name')}<Input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></Label>
        <Label>{t('rate')}<Input inputMode="decimal" placeholder={t('optional')} value={rate} onChange={(event) => setRate(event.target.value)} /></Label>
        <Label>{t('opening')}<Input inputMode="decimal" placeholder={t('optional')} value={opening} onChange={(event) => setOpening(event.target.value)} /></Label>
        {error && <Alert variant="destructive">{t(error)}</Alert>}
        <Button size="lg" type="submit" className="self-start">{t('review')}</Button>
      </form>
    </Card>}
  </>;
}
