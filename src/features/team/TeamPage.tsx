import { useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Share2, UserPlus, Users } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { AmountRow, Avatar, ConfirmActions } from '@/components/diary';
import { useSnackbar } from '@/components/Snackbar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  crewBalances, crewDayItems, crewMarks, crewShareText, type CrewAttendance, type CrewData, type CrewEntry,
} from '@core/crew';
import { parsePaise, todayInKolkata } from '@core/demoLedger';
import { formatDay } from '@core/dates';
import { formatMoney } from '@core/format';
import { loadCrew, saveCrew, saveCrewMember } from '@/lib/supabaseDiary';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

const newId = () => crypto.randomUUID();

// The tab-only demo keeps the team in memory, like the rest of the demo diary.
const demoCrew: CrewData = { members: [], entries: [] };

type Pending = { key: string; items: Omit<CrewEntry, 'id'>[]; title: string };

/** Team mode for a mistri: workers, today's attendance, payments and each worker's record. */
export function TeamPage() {
  const { mode, profile } = useDiaryProfile();
  const { language } = useLanguage();
  const snackbar = useSnackbar();
  const queryClient = useQueryClient();
  const connected = mode === 'connected';
  const query = useQuery({ queryKey: ['crew', mode], queryFn: async () => connected ? loadCrew() : structuredClone(demoCrew), enabled: mode !== null });
  const today = todayInKolkata();
  const [marks, setMarks] = useState<Record<string, CrewAttendance>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [rate, setRate] = useState('');
  const [paying, setPaying] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);
  const data = query.data;
  if (!data) return <p>{t('loading')}</p>;
  const money = (paise: number) => formatMoney(paise, language);
  const balances = crewBalances(data);
  const saved = crewMarks(data, today);
  const members = data.members.filter((member) => !member.archived);

  async function write(action: () => Promise<void>) {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ['crew'] });
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const paise = rate.trim() ? parsePaise(rate) : 0;
    if (!name.trim() || paise === null || paise > 1_000_000_000) return setInvalid(true);
    setInvalid(false);
    const member = { id: newId(), name: name.trim().slice(0, 80), rate: paise };
    const ok = await write(async () => {
      if (connected) await saveCrewMember(member);
      else demoCrew.members.push(member);
    });
    if (ok) {
      setName('');
      setRate('');
      setAdding(false);
    }
  }

  function reviewDay() {
    const items = crewDayItems(data!, today, marks);
    if (!items.length) return setInvalid(true);
    setInvalid(false);
    setPending({ key: newId(), items, title: t('markToday') });
  }

  function reviewPay(memberId: string) {
    const paise = parsePaise(payAmount);
    if (!paise || paise > 1_000_000_000) return setInvalid(true);
    setInvalid(false);
    setPending({ key: newId(), items: [{ memberId, kind: 'payment', day: today, amount: paise }], title: t('payMember') });
  }

  async function confirm() {
    if (!pending) return;
    // The same key is sent again if this is retried, so the command is saved once (rule 4).
    const ok = await write(async () => {
      if (connected) await saveCrew(pending.key, pending.items);
      else if (!demoCrew.entries.some((entry) => entry.commandId === pending.key)) {
        demoCrew.entries.push(...pending.items.map((item) => ({ ...item, id: newId(), commandId: pending.key })));
      }
    });
    if (!ok) return;
    snackbar.show(pending.items[0].kind === 'payment' ? t('memberPaid') : t('teamSaved'));
    setPending(null);
    setMarks({});
    setPaying(null);
    setPayAmount('');
  }

  const nameOf = (id: string) => data.members.find((member) => member.id === id)?.name ?? '';

  if (pending) {
    const total = pending.items.reduce((sum, item) => sum + item.amount, 0);
    return <section aria-labelledby="team-confirm" className="flex flex-col gap-4">
      <h1 id="team-confirm" className="m-0 text-2xl font-bold">{pending.title}</h1>
      <p className="m-0 text-muted-foreground">{formatDay(today, language, today)}</p>
      <div className="rounded-2xl border bg-card px-4 shadow-sm">
        {pending.items.map((item) => <AmountRow key={item.memberId} label={nameOf(item.memberId) + (item.attendance ? ' · ' + t(item.attendance) : '')}
          value={money(item.amount)} />)}
        <AmountRow last strong label={t(pending.items[0].kind === 'payment' ? 'teamPaid' : 'totalEarned')} value={money(total)} />
      </div>
      {failed && <Alert variant="destructive">{t('storageFailed')}</Alert>}
      <ConfirmActions busy={busy} onConfirm={() => void confirm()} onCancel={() => setPending(null)} />
      <p className="m-0 text-center text-sm text-muted-foreground">{t('nothingSavedYet')}</p>
    </section>;
  }

  return <section aria-labelledby="team-title" className="flex flex-col gap-4">
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand"><Users className="size-6" /></span>
      <div>
        <h1 id="team-title" className="m-0 text-2xl font-bold">{t('team')}</h1>
        <p className="m-0 text-sm text-muted-foreground">{t('teamIntro')}</p>
      </div>
    </div>
    {failed && <Alert variant="destructive">{t('storageFailed')}</Alert>}
    {invalid && <Alert variant="destructive">{t('invalid')}</Alert>}
    {!members.length && <p className="m-0 rounded-2xl border border-dashed p-4 text-center text-muted-foreground">{t('teamEmpty')}</p>}
    {members.length > 0 && <div className="flex flex-col gap-3">
      <h2 className="m-0 text-lg font-bold">{t('markToday')} · {formatDay(today, language, today)}</h2>
      {members.map((member) => {
        const row = balances[member.id];
        const done = saved[member.id];
        return <div key={member.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <Avatar name={member.name} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-lg font-bold">{member.name}</span>
              <span className="text-sm text-muted-foreground">{member.rate ? money(member.rate) + ' / ' + t('full') : ''}</span>
            </div>
            <div className="text-right">
              <span className="block text-xs text-muted-foreground">{t('teamPending')}</span>
              <span className={cn('tabular text-xl font-bold', row.pending > 0 ? 'text-primary' : '')}>{money(Math.max(0, row.pending))}</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-sm">
            <span><span className="block text-muted-foreground">{t('teamEarned')}</span><b className="tabular">{money(row.earned)}</b></span>
            <span><span className="block text-muted-foreground">{t('teamPaid')}</span><b className="tabular">{money(row.paid)}</b></span>
            <span><span className="block text-muted-foreground">{t('daysWorked')}</span><b className="tabular">{row.days}</b></span>
          </div>
          {done ? <p className="m-0 rounded-xl bg-secondary px-3 py-2 text-center font-semibold">{t(done)} ✓</p>
            : <div className="grid grid-cols-3 gap-2" role="group" aria-label={member.name}>
              {(['full', 'half', 'absent'] as const).map((value) => <button key={value} type="button" aria-pressed={marks[member.id] === value}
                onClick={() => setMarks((current) => ({ ...current, [member.id]: value }))}
                className={cn('min-h-12 rounded-xl border-2 px-1 text-sm font-semibold whitespace-normal',
                  marks[member.id] === value ? 'border-primary bg-secondary text-primary' : 'border-input bg-background')}>{t(value)}</button>)}
            </div>}
          {paying === member.id
            ? <div className="flex gap-2">
              <Input inputMode="decimal" aria-label={t('payAmount')} placeholder={t('payAmount')} value={payAmount}
                onChange={(event) => setPayAmount(event.target.value)} className="text-lg" />
              <Button onClick={() => reviewPay(member.id)}>{t('review')}</Button>
            </div>
            : <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => { setPaying(member.id); setPayAmount(''); }}>{t('payMember')}</Button>
              <Button variant="outline" asChild>
                <a href={'https://wa.me/?text=' + encodeURIComponent(crewShareText(data, member, profile.name, language))} target="_blank" rel="noreferrer">
                  <Share2 />{t('shareMember')}</a>
              </Button>
            </div>}
        </div>;
      })}
      <Button size="lg" disabled={!Object.keys(marks).length} onClick={reviewDay}>{t('review')}</Button>
    </div>}
    {adding
      ? <form className="flex flex-col gap-3 rounded-2xl border bg-card p-4" onSubmit={addMember} noValidate>
        <Label>{t('memberName')}<Input required value={name} maxLength={80} onChange={(event) => setName(event.target.value)} /></Label>
        <Label>{t('memberRate')}<Input inputMode="decimal" value={rate} onChange={(event) => setRate(event.target.value)} /></Label>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" onClick={() => setAdding(false)}>{t('cancel')}</Button>
          <Button type="submit" disabled={busy}>{t('addMember')}</Button>
        </div>
      </form>
      : <Button variant="outline" size="lg" onClick={() => setAdding(true)}><UserPlus />{t('addMember')}</Button>}
  </section>;
}

function useDiaryProfile() {
  const { mode, data } = useDiary();
  return { mode, profile: data?.profile ?? { name: '' } };
}
