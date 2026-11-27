import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Mic, PencilLine, Undo2 } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { ConfirmActions, Facts, type Flash } from '@/components/diary';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { lastUndoable, periodSummary, todayInKolkata } from '@/lib/demoLedger';
import { formatMoney } from '@/lib/format';
import { t } from '@/locales/i18n';

/** PRD screen 2: total pending, this month's earnings, a large microphone button. */
export function HomePage() {
  const { mode, data, busy, undo } = useDiary();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [confirmUndo, setConfirmUndo] = useState(Boolean((location.state as { undo?: boolean } | null)?.undo));
  if (!data) return <p>{t('loading')}</p>;

  const employers = data.employers.filter((employer) => !employer.archived);
  const pending = Object.values(data.balances).reduce((sum, balance) => sum + balance.pending, 0);
  const monthly = periodSummary(data.entries, todayInKolkata().slice(0, 7)).earned;
  const last = lastUndoable(data.entries);

  async function confirm() {
    if (!last) return;
    if (await undo(last)) navigate('/', { replace: true, state: { notice: 'undone' } satisfies Flash });
  }

  return <>
    <section className="flex flex-col gap-4 rounded-xl bg-primary p-5 text-primary-foreground">
      <p className="m-0 text-sm font-bold">
        {t(mode === 'connected' ? 'connected' : 'demo')}{data.entries.some((entry) => entry.sample) && ' · ' + t('sample')}
      </p>
      <h1 className="m-0 text-2xl font-extrabold">{t('dashboard')}</h1>
      <dl className="m-0 grid grid-cols-2 gap-3">
        {[[t('totalPending'), pending], [t('monthly'), monthly]].map(([label, value]) =>
          <div key={label} className="rounded-lg bg-white/10 px-4 py-3">
            <dt className="text-sm font-semibold">{label}</dt>
            <dd className="m-0 text-3xl font-extrabold">{formatMoney(Number(value), language)}</dd>
          </div>)}
      </dl>
      <Link to="/voice" className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl bg-white text-xl font-extrabold text-primary no-underline shadow-md">
        <Mic aria-hidden="true" className="size-12" />{t('speakEntry')}
      </Link>
      <Button asChild variant="secondary" size="lg"><Link to="/entries/new"><PencilLine />{t('manualEntry')}</Link></Button>
    </section>

    {confirmUndo && last && <Card>
      <CardTitle>{t('confirmVoid')}</CardTitle>
      <Facts items={[[t(last.kind), formatMoney(last.amount, language)], [t('date'), last.day]]} />
      <ConfirmActions busy={busy} onConfirm={() => void confirm()} onCancel={() => setConfirmUndo(false)} />
    </Card>}

    <Card>
      <CardHeader><CardTitle>{t('balances')}</CardTitle></CardHeader>
      <CardContent>
        {employers.length === 0 && <p className="m-0">{t('emptyEmployers')}</p>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {employers.map((employer) => {
            const balance = data.balances[employer.id] ?? { pending: 0, advance: 0 };
            return <li key={employer.id}>
              <Link to={`/employers/${employer.id}`}
                className="flex min-h-14 items-center justify-between gap-3 rounded-lg border px-4 font-semibold text-foreground no-underline hover:bg-accent">
                <span>{employer.name}</span>
                <span>{t(balance.advance ? 'advanceHeld' : 'pending')} <strong>{formatMoney(balance.advance || balance.pending, language)}</strong></span>
              </Link>
            </li>;
          })}
        </ul>
        {last && !confirmUndo && <Button variant="outline" className="self-start" onClick={() => setConfirmUndo(true)}>
          <Undo2 />{t('undo')}
        </Button>}
      </CardContent>
    </Card>
  </>;
}
