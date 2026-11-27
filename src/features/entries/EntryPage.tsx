import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { UserPlus, Volume2 } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { ConfirmActions, EmployerPicker, Facts, type Flash } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { parsePaise, todayInKolkata, workAmount, type Attendance, type EntryKind } from '@/lib/demoLedger';
import { formatMoney } from '@/lib/format';
import { savedReply } from '@/lib/reply';
import { speak } from '@/lib/speech';
import type { EntryDraft } from '@/lib/supabaseDiary';
import { dailyRateForEntry, matchVoiceEmployer, type EntryFormKind, type VoiceEntryFields } from '@/lib/voiceEntry';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates';

const kinds: EntryFormKind[] = ['work', 'payment', 'workAndPayment', 'advance', 'deduction', 'statement'];

export type EntryState = { voice?: VoiceEntryFields; spokenName?: string; employerId?: string; kind?: EntryKind };

/** R6 and R7: every record type by hand or from a voice draft, always confirmed before saving. */
export function EntryPage() {
  const { data, busy, mode, saveEntry } = useDiary();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as EntryState;
  const voice = state.voice ?? null;
  const today = todayInKolkata();
  const employers = data?.employers.filter((employer) => !employer.archived) ?? [];
  const match = voice ? matchVoiceEmployer(state.spokenName ?? null, employers) : { candidates: [] };

  const [employerId, setEmployerId] = useState(voice ? voice.employerId : state.employerId || employers[0]?.id || '');
  const [kind, setKind] = useState<EntryFormKind>(voice?.kind ?? state.kind ?? 'work');
  const [day, setDay] = useState(voice?.day ?? today);
  const [month, setMonth] = useState(voice?.month ?? today.slice(0, 7));
  const [attendance, setAttendance] = useState<Attendance | ''>(voice ? voice.attendance : 'full');
  const [amount, setAmount] = useState(voice?.amount ?? '');
  const [overtime, setOvertime] = useState(voice?.overtime ?? '');
  const [payment, setPayment] = useState(voice?.payment ?? '');
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const [error, setError] = useState<'invalid' | 'duplicate' | null>(null);
  const [voiceUnavailable, setVoiceUnavailable] = useState(false);
  if (!data) return <p>{t('loading')}</p>;

  const employer = employers.find((item) => item.id === employerId);
  const includesWork = kind === 'work' || kind === 'workAndPayment';
  const includesPayment = kind === 'workAndPayment';
  // Two employers with a matching name: offer only those, so the worker picks the right one.
  const choices = !employerId && match.candidates.length > 1 ? match.candidates : employers;

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const date = kind === 'statement' ? month + '-01' : day;
    if (!employer || !date || !diaryDate(date, today)) return setError('invalid');
    if (includesWork && data!.entries.some((item) => item.employerId === employerId && item.kind === 'work'
      && item.day === date && !item.voided)) return setError('duplicate');
    let work: EntryDraft['work'];
    let value: number | null;
    if (includesWork) {
      if (!attendance) return setError('invalid');
      if (attendance === 'absent') {
        work = { attendance, rate: 0, overtime: 0 };
        value = 0;
      } else {
        const entered = amount.trim();
        const base = entered ? parsePaise(entered) : employer.rate;
        const extra = parsePaise(overtime || '0');
        if (!base || extra === null) return setError('invalid');
        const rate = dailyRateForEntry(base, attendance, Boolean(voice && entered));
        if (rate > 1_000_000_000) return setError('invalid');
        work = { attendance, rate, overtime: extra };
        value = workAmount(rate, attendance, extra);
      }
    } else {
      value = parsePaise(amount);
      if (value === null || (kind !== 'statement' && value === 0)) return setError('invalid');
    }
    const paymentAmount = includesPayment ? parsePaise(payment) : undefined;
    if (paymentAmount === null || paymentAmount === 0) return setError('invalid');
    setError(null);
    setVoiceUnavailable(false);
    // One id per confirmation: it is the idempotency key, reused if the save is retried.
    setDraft({
      id: crypto.randomUUID(), employerId, kind: includesPayment ? 'work' : kind as EntryKind,
      day: date, amount: value, work, paymentAmount, source: voice ? 'voice' : 'tap',
    });
  }

  async function confirm() {
    if (!draft) return;
    const saved = await saveEntry(draft);
    if (!saved) return;
    const stored = saved.employers.find((item) => item.id === draft.employerId);
    const reply = stored ? savedReply(language, stored.name, saved.balances[stored.id] ?? { pending: 0, advance: 0 }) : undefined;
    if (reply && draft.source === 'voice') speak(reply, language);
    navigate('/', { state: { notice: mode === 'connected' ? 'stored' : 'saved', reply } satisfies Flash });
  }

  if (draft && employer) {
    const combined = draft.paymentAmount !== undefined;
    const items: [string, ReactNode][] = [
      [t('employer'), employer.name], [t('type'), t(combined ? 'workAndPayment' : draft.kind)],
      [draft.kind === 'statement' ? t('period') : t('date'), draft.kind === 'statement' ? draft.day.slice(0, 7) : draft.day],
      [t(combined ? 'earnedAmount' : 'entryTotal'), formatMoney(draft.amount, language)],
    ];
    if (draft.work) items.push([t('attendance'), t(draft.work.attendance)]);
    if (combined) items.push([t('paidAmount'), formatMoney(draft.paymentAmount!, language)]);
    return <Card>
      <CardTitle as="h1">{t('reviewEntry')}</CardTitle>
      <Facts items={items} />
      <ConfirmActions busy={busy} onConfirm={() => void confirm()} onEdit={() => setDraft(null)} onCancel={() => navigate('/')} />
      <Button variant="outline" className="self-start" onClick={() =>
        setVoiceUnavailable(!speak(items.map(([label, value]) => label + ' ' + value).join('. '), language))}>
        <Volume2 />{t('read')}
      </Button>
      {voiceUnavailable && <p className="m-0">{t('noVoice')}</p>}
    </Card>;
  }

  return <Card>
    <CardTitle as="h1">{t(voice ? 'voiceDraft' : 'entry')}</CardTitle>
    {voice && <Alert>
      {employerId ? t('voiceCheckFields')
        : match.candidates.length > 1 ? t('voiceChooseEmployer', { name: state.spokenName })
        : t('voiceSelectEmployer')}
      {!employerId && match.candidates.length === 0 && state.spokenName &&
        <Button asChild variant="outline" size="sm" className="self-start">
          <Link to="/employers" state={{ name: state.spokenName }}><UserPlus />{t('addSpokenEmployer', { name: state.spokenName })}</Link>
        </Button>}
    </Alert>}
    {employers.length === 0 ? <>
      <p className="m-0">{t('emptyEmployers')}</p>
      <Button asChild size="lg" className="self-start"><Link to="/employers">{t('addEmployer')}</Link></Button>
    </> : <form className="flex flex-col gap-4" onSubmit={review}>
      <EmployerPicker employers={choices} value={employerId} onChange={setEmployerId} />
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 font-semibold">{t('type')}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {kinds.map((item) => <label key={item} className={cn(
            'flex min-h-14 cursor-pointer items-center gap-2 rounded-lg border-2 px-3 font-semibold',
            kind === item ? 'border-primary bg-accent' : 'border-input')}>
            <input type="radio" name="entry-kind" value={item} checked={kind === item} className="size-5 accent-primary"
              onChange={() => { setKind(item); setAmount(''); setError(null); }} />
            <span>{t(item)}</span>
          </label>)}
        </div>
      </fieldset>
      {kind === 'statement'
        ? <Label>{t('period')}<Input required type="month" max={today.slice(0, 7)} value={month} onChange={(event) => setMonth(event.target.value)} /></Label>
        : <Label>{t('date')}<Input required type="date" max={today} value={day} onChange={(event) => setDay(event.target.value)} /></Label>}
      {includesWork && <Label>{t('attendance')}
        <NativeSelect required value={attendance} onChange={(event) => setAttendance(event.target.value as Attendance | '')}>
          <option value="">{t('selectAttendance')}</option>
          <option value="full">{t('full')}</option><option value="half">{t('half')}</option><option value="absent">{t('absent')}</option>
        </NativeSelect>
      </Label>}
      {(!includesWork || attendance !== 'absent') && <Label>{t(includesWork ? voice ? 'dayWage' : 'rate' : 'amount')}
        <Input inputMode="decimal" required={!includesWork || !employer?.rate} value={amount}
          onChange={(event) => setAmount(event.target.value)} placeholder={includesWork && employer?.rate ? t('optional') : undefined} />
      </Label>}
      {includesWork && attendance !== 'absent' && <Label>{t('overtime')}
        <Input inputMode="decimal" placeholder={t('optional')} value={overtime} onChange={(event) => setOvertime(event.target.value)} />
      </Label>}
      {includesPayment && <Label>{t('paidAmountInput')}
        <Input required inputMode="decimal" value={payment} onChange={(event) => setPayment(event.target.value)} />
      </Label>}
      {error && <Alert variant="destructive">
        {t(error)}
        {error === 'duplicate' && employer && <Button asChild variant="outline" size="sm" className="self-start">
          <Link to={`/employers/${employer.id}`}>{t('openEmployer')}</Link>
        </Button>}
      </Alert>}
      <Button size="lg" type="submit" className="self-start">{t('review')}</Button>
    </form>}
  </Card>;
}
