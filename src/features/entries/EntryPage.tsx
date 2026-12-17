import { useEffect, useRef, useState, type FormEvent } from 'react';
import { count } from '@/lib/usage';
import { Link, useLocation, useNavigate } from 'react-router';
import { Mic, Pencil, UserPlus, Volume2 } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { AmountRow, Avatar, Chip, ConfirmActions, EmployerPicker, type Flash } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { useSnackbar } from '@/components/Snackbar';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { parsePaise, todayInKolkata, type Attendance } from '@core/demoLedger';
import { createRecognition, speechRecognitionAvailable, transcriptOf, type Recognition } from '@/lib/browserSpeech';
import { formatMoney, formatMonth, type Language } from '@core/format';
import { formatDay } from '@core/dates';
import { balanceAfter, buildDraft, usualChoices, draftFacts, formatUnits } from '@core/draft';
import { overtimePay, parseUnits, payBases, type PayBasis } from '@core/wages';
import { paiseToInput } from '@core/format';
import { readAnswer } from '@core/yesNo';
import { savedReply } from '@core/reply';
import { speak } from '@/lib/speech';
import type { EntryDraft } from '@/lib/supabaseDiary';
import { matchVoiceEmployer, type EntryFormKind, type VoiceEntryFields } from '@core/voiceEntry';
import { kindIcons } from '@/lib/choiceIcons';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';
import { withAdvanceCleared } from '@core/advice';
import { MinWageNote } from '@/components/MinWage';

/** One id per draft: the idempotency key for save_entry, reused on retries (rule 4). */
const newId = () => crypto.randomUUID();

const kinds: EntryFormKind[] = ['work', 'payment', 'workAndPayment', 'advance', 'deduction', 'statement'];

export type EntryState = {
  voice?: VoiceEntryFields;
  spokenName?: string;
  /** Quick actions and "Same as yesterday": fields filled in, still reviewed and confirmed. */
  prefill?: { kind?: EntryFormKind; employerId?: string; attendance?: Attendance; amount?: string; overtime?: string; day?: string };
};

/** R6 and R7: every record type by hand or from a voice draft, always confirmed before saving. */
export function EntryPage() {
  const { data, busy, mode, saveEntry } = useDiary();
  const snackbar = useSnackbar();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as EntryState;
  const voice = state.voice ?? null;
  const today = todayInKolkata();
  const employers = data?.employers.filter((employer) => !employer.archived) ?? [];
  // Phone-only preference: start with the employer and attendance this worker uses most (from their own records).
  const [usual] = useState(() => usualChoices(data?.entries ?? [], employers, today));
  const match = voice ? matchVoiceEmployer(state.spokenName ?? null, employers) : { candidates: [] };

  const prefill = state.prefill ?? {};
  const [employerId, setEmployerId] = useState(voice ? voice.employerId : prefill.employerId || usual.employerId || employers[0]?.id || '');
  const [kind, setKind] = useState<EntryFormKind>(voice?.kind ?? prefill.kind ?? 'work');
  const [day, setDay] = useState(voice?.day ?? (prefill.day && prefill.day <= today ? prefill.day : today));
  const [month, setMonth] = useState(voice?.month ?? today.slice(0, 7));
  const [attendance, setAttendance] = useState<Attendance | ''>(voice ? voice.attendance : prefill.attendance ?? usual.attendance);
  const [amount, setAmount] = useState(voice?.amount ?? prefill.amount ?? '');
  const [overtime, setOvertime] = useState(voice?.overtime ?? prefill.overtime ?? '');
  const [payment, setPayment] = useState(voice?.payment ?? '');
  const [basis, setBasis] = useState<PayBasis>('day');
  const [units, setUnits] = useState('');
  const [overtimeHours, setOvertimeHours] = useState(voice?.overtimeHours ?? '');
  const fields = () => ({ employerId, kind, day, month, attendance, amount, overtime, payment, basis, units });
  const [changing, setChanging] = useState(false);
  // A complete voice draft skips the form and goes straight to the read-aloud confirm screen.
  const [initial] = useState(() => voice && data ? buildDraft({
    employerId: voice.employerId, kind: voice.kind, day: voice.day, month: voice.month, // no spoken month: ask
    attendance: voice.attendance, amount: voice.amount, overtime: voice.overtime, payment: voice.payment,
    entries: data.entries, employers, today, voice: true, newId,
  }) : null);
  const [draft, setDraft] = useState<EntryDraft | null>(initial && typeof initial === 'object' ? initial : null);
  const [error, setError] = useState<'invalid' | 'duplicate' | null>(initial === 'duplicate' ? 'duplicate' : null);
  const [voiceUnavailable, setVoiceUnavailable] = useState(false);
  const readFor = useRef<string | null>(null);
  useEffect(() => {
    if (!draft || draft.source !== 'voice' || readFor.current === draft.id) return;
    readFor.current = draft.id;
    const employerName = data?.employers.find((item) => item.id === draft.employerId)?.name ?? '';
    setVoiceUnavailable(!speak(draftFacts(draft, employerName, language).map(([label, value]) => label + ' ' + value)
      .join('. ') + '. ' + t('confirmQuestion'), language, () => setVoiceUnavailable(true)));
  }, [draft, data, language]);
  // An incomplete voice draft says what is missing, out loud as well as on screen.
  const hinted = useRef(false);
  useEffect(() => {
    if (!voice || hinted.current || typeof initial !== 'string') return;
    hinted.current = true;
    const key = initial === 'duplicate' ? 'duplicate'
      : !voice.employerId ? (match.candidates.length > 1 ? 'voiceChooseEmployer' : 'voiceSelectEmployer') : 'voiceDraftIncomplete';
    speak(t(key, { name: state.spokenName }), language);
  }, [voice, initial, match.candidates.length, state.spokenName, language]);
  if (!data) return <p>{t('loading')}</p>;

  const employer = employers.find((item) => item.id === employerId);
  const includesWork = kind === 'work' || kind === 'workAndPayment';
  const includesPayment = kind === 'workAndPayment';
  // Two employers with a matching name: offer only those, so the worker picks the right one.
  const choices = !employerId && match.candidates.length > 1 ? match.candidates : employers;

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = buildDraft({ ...fields(), entries: data!.entries, employers, today, voice: Boolean(voice), newId });
    if (typeof result === 'string') return setError(result);
    setError(null);
    setVoiceUnavailable(false);
    setDraft(result);
  }

  async function confirm() {
    if (!draft) return;
    const before = data?.balances[draft.employerId];
    const saved = await saveEntry(draft);
    if (!saved) return;
    count('saved');
    if (draft.source !== 'voice') count('manual_entry');
    const stored = saved.employers.find((item) => item.id === draft.employerId);
    const reply = stored ? withAdvanceCleared(savedReply(language, stored.name, saved.balances[stored.id] ?? { pending: 0, advance: 0 }),
      stored.name, before, saved.balances[stored.id]) : undefined;
    if (reply && draft.source === 'voice') speak(reply, language);
    navigate('/', { state: { notice: mode === 'connected' ? 'stored' : 'saved', reply } satisfies Flash });
    snackbar.show(t('entrySaved'), { label: t('undoAction'), onClick: () => navigate('/', { state: { undo: true } }) });
  }

  function cancel() {
    navigate('/', { state: { notice: 'notSaved' } satisfies Flash });
  }

  // The confirm sheet (R6): who, when, the amounts, and the balance once this is saved.
  if (draft && employer) {
    const items = draftFacts(draft, employer.name, language);
    const money = (paise: number) => formatMoney(paise, language);
    const after = balanceAfter(data.balances[employer.id] ?? { pending: 0, advance: 0 }, draft);
    const combined = draft.paymentAmount !== undefined;
    return <section aria-labelledby="confirm-title" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 id="confirm-title" className="m-0 text-2xl font-bold">{t('reviewEntry')}</h1>
        {draft.source === 'voice' && <Chip tone="marigold" icon={Volume2} label={t('readingAloud')} />}
      </div>
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Avatar name={employer.name} size={52} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-xl font-bold">{employer.name}</span>
            <span className="text-[15px] text-muted-foreground">
              <span>{draft.kind === 'statement' ? formatMonth(draft.day.slice(0, 7), language) : formatDay(draft.day, language)}</span>
              {draft.work && <> · <span>{draft.work.basis && draft.work.basis !== 'day' && draft.work.units && draft.work.unitRate
                ? t(draft.work.basis === 'piece' ? 'pieceSummary' : 'hourSummary',
                  { units: formatUnits(draft.work.units), rate: formatMoney(draft.work.unitRate, language) })
                : t(draft.work.attendance)}</span></>}
            </span>
          </div>
          <Chip label={t(combined ? 'workAndPayment' : draft.kind)} />
        </div>
        <div className="rounded-xl bg-background px-4">
          <AmountRow label={t(combined || draft.kind === 'work' ? 'earnedAmount' : 'entryTotal')} value={money(draft.amount)}
            last={draft.kind === 'statement'} />
          {combined && <AmountRow label={t('paidAmount')} value={money(draft.paymentAmount!)} minus />}
          {draft.kind !== 'statement' && <AmountRow last strong label={t(after.advance ? 'advanceAfter' : 'balanceAfter')}
            value={money(after.advance || after.pending)} />}
        </div>
      </div>
      {draft.work && (!draft.work.basis || draft.work.basis === 'day') && draft.work.attendance !== 'absent' &&
        <MinWageNote rate={draft.work.rate} minimum={data.profile.minWage} language={language} />}
      {changing && <form className="flex flex-col gap-3 rounded-2xl border-2 border-primary bg-card p-4" noValidate onSubmit={(event) => {
          event.preventDefault();
          // The same draft id is kept: nothing has been saved yet, and the confirmation still has one UUID (rule 4).
          const result = buildDraft({ ...fields(), entries: data.entries, employers, today, voice: draft.source === 'voice', newId: () => draft.id });
          if (typeof result === 'string') return setError(result);
          setError(null);
          setDraft(result);
          setChanging(false);
        }}>
          <EmployerPicker employers={employers} value={employerId} onChange={setEmployerId} />
          {draft.kind !== 'statement' && <Label>{t('date')}
            <Input type="date" max={today} value={day} onChange={(event) => setDay(event.target.value)} className="text-base" /></Label>}
          {(!includesWork || attendance !== 'absent') && <Label>{t(includesWork ? 'rate' : 'amount')}
            <Input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} className="tabular text-xl font-bold" /></Label>}
          {includesPayment && <Label>{t('paidAmountInput')}
            <Input inputMode="decimal" value={payment} onChange={(event) => setPayment(event.target.value)} className="tabular text-xl font-bold" /></Label>}
          {error && <Alert variant="destructive">{t(error)}</Alert>}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => setChanging(false)}>{t('cancel')}</Button>
            <Button type="submit">{t('review')}</Button>
          </div>
          {/* Type, attendance, overtime and the rest are changed on the full form. */}
          <Button type="button" variant="ghost" className="text-primary" onClick={() => { setChanging(false); setDraft(null); }}>
            <Pencil />{t('editAll')}</Button>
        </form>}
      {draft.source === 'voice' && !changing && <VoiceAnswer language={language} busy={busy} onAnswer={(answer) => {
        if (answer === 'yes') void confirm();
        else if (answer === 'no') cancel();
        else setChanging(true);
      }} />}
      {!changing && <ConfirmActions busy={busy} onConfirm={() => void confirm()} onEdit={() => setChanging(true)} onCancel={cancel} />}
      <Button variant="ghost" className="text-primary" onClick={() =>
        setVoiceUnavailable(!speak(items.map(([label, value]) => label + ' ' + value).join('. '), language,
          () => setVoiceUnavailable(true)))}>
        <Volume2 />{t('read')}
      </Button>
      {voiceUnavailable && <p className="m-0 text-center">{t('noVoice')}</p>}
      <p className="m-0 text-center text-sm text-muted-foreground">{t('nothingSavedYet')}</p>
    </section>;
  }

  return <Card>
    <CardTitle as="h1">{t(voice ? 'voiceDraft' : 'entry')}</CardTitle>
    {voice && <Alert>
      {employerId ? t(initial === 'invalid' ? 'voiceDraftIncomplete' : 'voiceCheckFields')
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
          {kinds.map((item) => { const Icon = kindIcons[item]; return <label key={item} className={cn(
            'flex min-h-14 min-w-0 cursor-pointer items-center gap-2 rounded-lg border-2 px-2.5 py-2 font-semibold leading-tight',
            kind === item ? 'border-primary bg-accent' : 'border-input')}>
            <input type="radio" name="entry-kind" value={item} checked={kind === item} className="size-5 accent-primary"
              onChange={() => { setKind(item); setAmount(''); setError(null); }} />
            <Icon aria-hidden="true" className="size-5 shrink-0 text-primary" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{t(item)}</span>
          </label>; })}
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
      {includesWork && attendance === 'full' && <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 font-semibold">{t('payBasis')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {payBases.map((item) => <button key={item} type="button" aria-pressed={basis === item}
            onClick={() => { setBasis(item); setAmount(''); setUnits(''); }}
            className={cn('min-h-12 rounded-lg border-2 font-semibold', basis === item ? 'border-primary bg-accent text-primary' : 'border-input')}>
            {t('basis_' + item)}</button>)}
        </div>
      </fieldset>}
      {includesWork && attendance === 'full' && basis !== 'day' && <Label>{t(basis === 'piece' ? 'unitsPiece' : 'unitsHour')}
        <Input required inputMode="decimal" value={units} onChange={(event) => setUnits(event.target.value)} />
      </Label>}
      {(!includesWork || attendance !== 'absent') && <Label>{t(includesWork && basis !== 'day' && attendance === 'full'
        ? basis === 'piece' ? 'ratePiece' : 'rateHour' : includesWork ? voice ? 'dayWage' : 'rate' : 'amount')}
        <Input inputMode="decimal" required={!includesWork || !employer?.rate} value={amount}
          onChange={(event) => setAmount(event.target.value)} placeholder={includesWork && employer?.rate
            ? basis === 'day' || attendance !== 'full' ? t('usesRate', { amount: formatMoney(employer.rate, language) }) : t('optional') : undefined} />
      </Label>}
      {includesWork && attendance !== 'absent' && <Label>{t('overtime')}
        <Input inputMode="decimal" placeholder={t('optional')} value={overtime} onChange={(event) => setOvertime(event.target.value)} />
      </Label>}
      {includesWork && attendance === 'full' && basis === 'day' && (() => {
        const rate = parsePaise(amount) ?? employer?.rate ?? 0;
        const hours = parseUnits(overtimeHours, 'hour');
        return <Label>{t('overtimeHours')}
          <Input inputMode="decimal" placeholder={t('optional')} value={overtimeHours} onChange={(event) => setOvertimeHours(event.target.value)} />
          {rate > 0 && hours && <Button type="button" variant="quick" size="sm" className="self-start"
            onClick={() => setOvertime(paiseToInput(overtimePay(rate, hours)))}>
            {t('overtimeAtDouble', { amount: formatMoney(overtimePay(rate, hours), language) })}</Button>}
        </Label>;
      })()}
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


/**
 * Spoken confirmation (PRD P1). The worker taps this button, then says "haan", "nahin" or "badlo".
 * Only a clear "haan" saves; anything unclear changes nothing.
 */
export function VoiceAnswer({ language, busy, onAnswer }: {
  language: Language; busy: boolean; onAnswer: (answer: 'yes' | 'no' | 'edit') => void;
}) {
  const [state, setState] = useState<'idle' | 'listening' | 'unclear' | 'unsupported'>('idle');
  const recognition = useRef<Recognition | null>(null);
  useEffect(() => () => recognition.current?.abort(), []);

  function listen() {
    const recogniser = speechRecognitionAvailable() ? createRecognition(language) : null;
    if (!recogniser) return setState('unsupported');
    // Stop reading aloud so the app does not hear itself.
    window.speechSynthesis?.cancel();
    recogniser.continuous = false;
    recogniser.interimResults = false;
    let answered = false;
    recogniser.onresult = (event) => {
      const answer = readAnswer(transcriptOf(event));
      if (!answer || answered) return;
      answered = true;
      setState('idle');
      onAnswer(answer);
    };
    recogniser.onerror = () => undefined;
    recogniser.onend = () => {
      recognition.current = null;
      if (!answered) setState('unclear');
    };
    try {
      recogniser.start();
    } catch {
      return setState('unclear');
    }
    recognition.current = recogniser;
    setState('listening');
    window.setTimeout(() => recogniser.stop(), 6000);
  }

  return <div className="flex flex-col gap-2">
    <Button variant="outline" disabled={busy || state === 'listening'} onClick={listen}
      className="border-dashed border-primary/45 text-primary">
      <Mic />{t(state === 'listening' ? 'listeningAnswer' : 'confirmByVoice')}
    </Button>
    <p className="m-0 text-center text-sm text-muted-foreground">{t('confirmQuestion')}</p>
    {state === 'unclear' && <p role="status" className="m-0 font-semibold">{t('answerUnclear')}</p>}
    {state === 'unsupported' && <p role="status" className="m-0 font-semibold">{t('unsupported')}</p>}
  </div>;
}
