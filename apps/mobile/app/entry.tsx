import { useEffect, useMemo, useRef, useState } from 'react';
import { count } from '@/lib/usage';
import { useSnackbar } from '@/components/snackbar';
import { DatePickButton } from '@/components/date-pick';
import { parsePaise } from '@core/demoLedger.ts';
import { overtimePay, parseUnits, payBases, type PayBasis } from '@core/wages.ts';
import { formatUnits } from '@core/draft.ts';
import { paiseToInput } from '@core/format.ts';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, Mic, PencilLine, UserPlus, Volume2 } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { todayInKolkata, type Attendance } from '@core/demoLedger.ts';
import { formatDay } from '@core/dates.ts';
import { balanceAfter, buildDraft, usualChoices, draftFacts } from '@core/draft.ts';
import type { EntryDraft } from '@core/diaryApi.ts';
import { formatMoney, formatMonth, shiftMonth } from '@core/format.ts';
import { savedReply } from '@core/reply.ts';
import { withAdvanceCleared } from '@core/advice.ts';
import { MinWageNote } from '@/components/min-wage';
import { matchVoiceEmployer, type EntryFormKind, type VoiceEntryFields } from '@core/voiceEntry.ts';
import { readAnswer } from '@core/yesNo.ts';
import type { Prefill } from '@/components/flash';
import { AmountRow, Avatar, Button, Card, Chip, Choice, Field, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { newId } from '@/lib/supabase';
import { speak, stopSpeaking } from '@/lib/speech';
import { useListen } from '@/lib/useListen';
import { kindIcons } from '@/lib/choice-icons';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

const kinds: EntryFormKind[] = ['work', 'workAndPayment', 'payment', 'advance', 'deduction', 'statement'];
const parse = <T,>(value: string | undefined): T | null => {
  try {
    return value ? JSON.parse(value) as T : null;
  } catch {
    return null;
  }
};

/** R6 and R7: every record type by hand or from a voice draft, then a confirm sheet. Nothing saves without Confirm. */
export default function Entry() {
  const params = useLocalSearchParams<{ prefill?: string; voice?: string; spoken?: string; replaces?: string }>();
  const voice = useMemo(() => parse<VoiceEntryFields>(params.voice), [params.voice]);
  const prefill = useMemo(() => parse<Prefill>(params.prefill) ?? {}, [params.prefill]);
  const { data, busy, mode, saveEntry, setFlash, discardFailed } = useDiary();
  const snackbar = useSnackbar();
  const { language } = useLanguage();
  const today = todayInKolkata();
  const employers = data?.employers.filter((employer) => !employer.archived) ?? [];
  // Phone-only preference: start with the employer and attendance this worker uses most (from their own records).
  const [usual] = useState(() => usualChoices(data?.entries ?? [], employers, today));
  const match = voice ? matchVoiceEmployer(params.spoken || null, employers) : { candidates: [] };

  const [employerId, setEmployerId] = useState(voice ? voice.employerId : prefill.employerId || usual.employerId || employers[0]?.id || '');
  const [kind, setKind] = useState<EntryFormKind>(voice?.kind ?? prefill.kind ?? 'work');
  const [day, setDay] = useState(voice?.day ?? (prefill.day && prefill.day <= today ? prefill.day : today));
  const [month, setMonth] = useState(voice?.month ?? '');
  const [attendance, setAttendance] = useState<Attendance | ''>(voice ? voice.attendance : prefill.attendance ?? usual.attendance);
  const [amount, setAmount] = useState(voice?.amount ?? prefill.amount ?? '');
  const [overtime, setOvertime] = useState(voice?.overtime ?? prefill.overtime ?? '');
  const [payment, setPayment] = useState(voice?.payment ?? prefill.payment ?? '');
  const [basis, setBasis] = useState<PayBasis>('day');
  const [units, setUnits] = useState('');
  const [overtimeHours, setOvertimeHours] = useState(voice?.overtimeHours ?? '');
  const [error, setError] = useState<'invalid' | 'duplicate' | null>(null);
  const [changing, setChanging] = useState(false);

  // A complete voice draft opens straight on the confirm sheet.
  const [initial] = useState(() => voice && data ? buildDraft({
    employerId: voice.employerId, kind: voice.kind, day: voice.day, month: voice.month, attendance: voice.attendance,
    amount: voice.amount, overtime: voice.overtime, payment: voice.payment, entries: data.entries, employers, today, voice: true, newId,
  }) : null);
  const [draft, setDraft] = useState<EntryDraft | null>(initial && typeof initial === 'object' ? initial : null);

  const employer = employers.find((item) => item.id === employerId);
  const money = (paise: number) => formatMoney(paise, language);

  async function confirm(current: EntryDraft) {
    stopSpeaking();
    const before = data?.balances[current.employerId];
    const saved = await saveEntry(current);
    if (!saved) return;
    count('saved');
    if (current.source !== 'voice') count('manual_entry');
    // Editing an upload the server refused: once the corrected entry is saved, the refused one is removed.
    if (params.replaces) await discardFailed(params.replaces);
    const stored = saved.employers.find((item) => item.id === current.employerId);
    const reply = stored ? withAdvanceCleared(savedReply(language, stored.name, saved.balances[stored.id] ?? { pending: 0, advance: 0 }),
      stored.name, before, saved.balances[stored.id]) : undefined;
    if (reply) speak(reply, language);
    setFlash({ notice: mode === 'connected' ? 'stored' : 'saved', reply });
    router.back();
    snackbar.show(t('entrySaved'), { label: t('undoAction'), onPress: () => router.push({ pathname: '/', params: { undo: '1' } }) });
  }

  function cancel() {
    stopSpeaking();
    setFlash({ notice: 'notSaved' });
    router.back();
  }

  // Spoken confirmation (P1): after tapping "Answer by voice", only a clear "haan" saves.
  const answer = useListen(language, (text) => {
    const reply = readAnswer(text);
    if (!draft || !reply) return speak(t('answerUnclear'), language);
    if (reply === 'yes') void confirm(draft);
    else if (reply === 'no') cancel();
    // "Badlo" opens the quick change on this screen, the same as the Change button.
    else setChanging(true);
  });

  // Read a voice draft aloud once; an incomplete one says what is missing.
  const spokenFor = useRef<string | null>(null);
  useEffect(() => {
    if (draft && draft.source === 'voice' && spokenFor.current !== draft.id) {
      spokenFor.current = draft.id;
      speak(draftFacts(draft, employer?.name ?? '', language).map(([label, value]) => label + ' ' + value).join('. ')
        + '. ' + t('confirmQuestion'), language);
    } else if (voice && !draft && typeof initial === 'string' && spokenFor.current === null) {
      spokenFor.current = 'hint';
      const key = initial === 'duplicate' ? 'duplicate'
        : !voice.employerId ? (match.candidates.length > 1 ? 'voiceChooseEmployer' : 'voiceSelectEmployer') : 'voiceDraftIncomplete';
      speak(t(key, { name: params.spoken }), language);
    }
  }, [draft, voice, initial, employer?.name, language, match.candidates.length, params.spoken]);

  if (!data) return <Screen><Txt>{t('loading')}</Txt></Screen>;

  function review() {
    const result = buildDraft({ employerId, kind, day, month, attendance, amount, overtime, payment, basis, units,
      entries: data!.entries, employers, today, voice: Boolean(voice), newId });
    if (typeof result === 'string') return setError(result);
    setError(null);
    setDraft(result);
  }

  if (draft && employer) {
    const balance = data.balances[employer.id] ?? { pending: 0, advance: 0 };
    const after = balanceAfter(balance, draft);
    const combined = draft.paymentAmount !== undefined;
    return <Screen edges={['top', 'bottom']} bottomSpace={32}>
      <TopBar title={t('checkTitle')} onBack={() => setDraft(null)}
        right={draft.source === 'voice' ? <Chip tone="marigold" icon={Volume2} label={t('readingAloud')} /> : undefined} />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={employer.name} size={52} />
          <View style={{ flex: 1 }}>
            <Txt variant="heading">{employer.name}</Txt>
            <Txt variant="small">
              {draft.kind === 'statement' ? formatMonth(draft.day.slice(0, 7), language) : formatDay(draft.day, language, today)}
              {draft.work ? ' · ' + (draft.work.basis && draft.work.basis !== 'day' && draft.work.units && draft.work.unitRate
                ? t(draft.work.basis === 'piece' ? 'pieceSummary' : 'hourSummary', { units: formatUnits(draft.work.units), rate: money(draft.work.unitRate) })
                : t(draft.work.attendance)) : ''}
            </Txt>
          </View>
          <Chip label={t(combined ? 'workAndPayment' : draft.kind)} />
        </View>
        <View style={{ backgroundColor: colors.ground, borderRadius: 18, paddingHorizontal: 16 }}>
          <AmountRow label={t(combined || draft.kind === 'work' ? 'earnedAmount' : 'entryTotal')} value={money(draft.amount)} />
          {combined && <AmountRow label={t('paidAmount')} value={'− ' + money(draft.paymentAmount!)} />}
          {draft.kind !== 'statement' && <AmountRow last strong label={t(after.advance ? 'advanceAfter' : 'balanceAfter')}
            value={money(after.advance || after.pending)} />}
        </View>
      </Card>

      {draft.work && (!draft.work.basis || draft.work.basis === 'day') && draft.work.attendance !== 'absent' &&
        <MinWageNote rate={draft.work.rate} minimum={data.profile.minWage} language={language} />}
      {changing ? <Card style={{ borderColor: colors.primary, borderWidth: 2 }}>
        {/* Change the employer, date or amount here. The draft keeps its id: nothing is saved yet (rules 3 and 4). */}
        <Choice label={t('employer')} value={employerId} onChange={setEmployerId}
          options={employers.map((item) => ({ value: item.id, label: item.name }))} />
        {draft.kind !== 'statement' && <View style={{ gap: 6 }}>
          <Txt variant="bodyStrong">{t('date')}: {formatDay(day, language, today)}</Txt>
          <DatePickButton value={day} today={today} onChange={setDay} />
        </View>}
        {(draft.kind !== 'work' || attendance !== 'absent') && <Field keyboardType="decimal-pad" value={amount} onChangeText={setAmount}
          label={t(draft.kind === 'work' ? 'rate' : 'amount')} />}
        {combined && <Field keyboardType="decimal-pad" label={t('paidAmountInput')} value={payment} onChangeText={setPayment} />}
        {error && <Notice tone="red"><Txt>{t(error)}</Txt></Notice>}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setChanging(false)} />
          <Button label={t('review')} style={{ flex: 1 }} onPress={() => {
            const result = buildDraft({ employerId, kind, day, month, attendance, amount, overtime, payment, basis, units,
              entries: data.entries, employers, today, voice: draft.source === 'voice', newId: () => draft.id });
            if (typeof result === 'string') return setError(result);
            setError(null);
            setDraft(result);
            setChanging(false);
          }} />
        </View>
        {/* Type, attendance, overtime and the rest are changed on the full form. */}
        <Button label={t('editAll')} icon={PencilLine} variant="ghost" onPress={() => { setChanging(false); setDraft(null); }} />
      </Card> : <>
        {draft.source === 'voice' && <Button variant="secondary" icon={Mic} disabled={busy || answer.listening}
          label={t(answer.listening ? 'listeningAnswer' : 'confirmByVoice')} onPress={() => { stopSpeaking(); void answer.start(); }} />}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {/* One Change button, next to Confirm as on the design: it opens the quick change on this screen. */}
          <Button label={t('edit')} icon={PencilLine} variant="secondary" style={{ flex: 1 }}
            onPress={() => { stopSpeaking(); setChanging(true); }} />
          <Button label={t('confirm')} icon={Check} style={{ flex: 2 }} disabled={busy} testID="confirm" onPress={() => void confirm(draft)} />
        </View>
        <Button label={t('cancel')} variant="ghost" onPress={cancel} />
      </>}
      <Txt variant="small" style={{ textAlign: 'center' }}>{t('nothingSavedYet')}</Txt>
    </Screen>;
  }

  const includesWork = kind === 'work' || kind === 'workAndPayment';
  const choices = !employerId && match.candidates.length > 1 ? match.candidates : employers;
  const uniqueDays = [...new Set([today, shiftDays(today, -1), shiftDays(today, -2), ...(voice?.day ? [voice.day] : []), day])];

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t(voice ? 'voiceDraft' : 'entry')} onBack={() => router.back()} />
    {voice && <Notice tone={employerId ? 'green' : 'marigold'}>
      <Txt>{employerId ? t(initial === 'invalid' ? 'voiceDraftIncomplete' : 'voiceCheckFields')
        : match.candidates.length > 1 ? t('voiceChooseEmployer', { name: params.spoken }) : t('voiceSelectEmployer')}</Txt>
      {!employerId && match.candidates.length === 0 && params.spoken ? <Button variant="quick" icon={UserPlus}
        label={t('addSpokenEmployer', { name: params.spoken })}
        onPress={() => router.replace({ pathname: '/employer/new', params: { name: params.spoken } })} /> : null}
    </Notice>}

    {employers.length === 0 ? <Card>
      <Txt>{t('emptyEmployers')}</Txt>
      <Button label={t('addEmployer')} onPress={() => router.replace('/employer/new')} />
    </Card> : <>
      <Choice label={t('employer')} value={employerId} onChange={setEmployerId}
        options={choices.map((item) => ({ value: item.id, label: item.name }))} />
      <Choice label={t('type')} value={kind} columns={2} onChange={(next) => { setKind(next); setAmount(''); setError(null); }}
        options={kinds.map((item) => ({ value: item, label: t(item), icon: kindIcons[item] }))} />
      {kind === 'statement'
        ? <Choice label={t('period')} value={month} onChange={setMonth}
          options={[today.slice(0, 7), shiftMonth(today.slice(0, 7), -1)].map((value) => ({ value, label: formatMonth(value, language) }))} />
        : <>
          <Choice label={t('date')} value={day} onChange={setDay}
            options={uniqueDays.map((value) => ({ value, label: formatDay(value, language, today) }))} />
          <DatePickButton value={day} today={today} onChange={setDay} />
        </>}
      {includesWork && <Choice label={t('attendance')} value={attendance} columns={3} onChange={setAttendance}
        options={(['full', 'half', 'absent'] as const).map((value) => ({ value, label: t(value) }))} />}
      {includesWork && attendance === 'full' && <Choice label={t('payBasis')} value={basis} columns={3}
        onChange={(next) => { setBasis(next); setAmount(''); setUnits(''); }}
        options={payBases.map((value) => ({ value, label: t('basis_' + value) }))} />}
      {includesWork && attendance === 'full' && basis !== 'day' && <Field keyboardType="decimal-pad"
        label={t(basis === 'piece' ? 'unitsPiece' : 'unitsHour')} value={units} onChangeText={setUnits} />}
      {(!includesWork || attendance !== 'absent') && <Field keyboardType="decimal-pad"
        label={t(includesWork && attendance === 'full' && basis !== 'day' ? basis === 'piece' ? 'ratePiece' : 'rateHour'
          : includesWork ? voice ? 'dayWage' : 'rate' : 'amount')} value={amount} onChangeText={setAmount}
        placeholder={includesWork && employer?.rate
          ? basis === 'day' || attendance !== 'full' ? t('usesRate', { amount: money(employer.rate) }) : t('optional') : undefined} />}
      {includesWork && attendance !== 'absent' && <Field keyboardType="decimal-pad" label={t('overtime')} value={overtime}
        onChangeText={setOvertime} placeholder={t('optional')} />}
      {includesWork && attendance === 'full' && basis === 'day' && (() => {
        const rate = parsePaise(amount) ?? employer?.rate ?? 0;
        const hours = parseUnits(overtimeHours, 'hour');
        return <View style={{ gap: 8 }}>
          <Field keyboardType="decimal-pad" label={t('overtimeHours')} value={overtimeHours} onChangeText={setOvertimeHours} placeholder={t('optional')} />
          {rate > 0 && hours ? <Button variant="quick" label={t('overtimeAtDouble', { amount: money(overtimePay(rate, hours)) })}
            onPress={() => setOvertime(paiseToInput(overtimePay(rate, hours)))} /> : null}
        </View>;
      })()}
      {kind === 'workAndPayment' && <Field keyboardType="decimal-pad" label={t('paidAmountInput')} value={payment} onChangeText={setPayment} />}
      {error && <Notice tone="red">
        <Txt style={{ color: colors.dangerInk }}>{t(error)}</Txt>
        {error === 'duplicate' && employer && <Button variant="secondary" label={t('openEmployer')}
          onPress={() => router.replace(`/employer/${employer.id}`)} />}
      </Notice>}
      <Button label={t('review')} onPress={review} testID="review" />
    </>}
  </Screen>;
}

function shiftDays(day: string, delta: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}
