import { useRef, useState } from 'react';
import { count } from '@/lib/usage';
import { Share, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mic, Share2, UserPlus, Wallet } from 'lucide-react-native';
import { useListen } from '@/lib/useListen';
import { speak } from '@/lib/speech';
import {
  crewBalances, crewDayItems, crewMarks, crewMarksFromSpeech, crewShareText, type CrewAttendance, type CrewData, type CrewEntry,
} from '@core/crew.ts';
import { parsePaise, todayInKolkata } from '@core/demoLedger.ts';
import { formatDay } from '@core/dates.ts';
import { loadCrew, saveCrew, saveCrewMember } from '@core/diaryApi.ts';
import { formatMoney } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { useSnackbar } from '@/components/snackbar';
import { AmountRow, Avatar, Button, Card, Choice, Field, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { newId } from '@/lib/supabase';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

// The tab-only demo keeps the team in memory, like the rest of the demo diary.
const demoCrew: CrewData = { members: [], entries: [] };

type Pending = { key: string; items: Omit<CrewEntry, 'id'>[]; title: string };

/** Team mode for a mistri (item 16): workers, today's attendance, payments and each worker's record. Needs internet. */
export default function Team() {
  const { mode, data: diary } = useDiary();
  const { language } = useLanguage();
  const snackbar = useSnackbar();
  const queryClient = useQueryClient();
  const connected = mode === 'connected';
  const query = useQuery({
    queryKey: ['crew', mode],
    queryFn: async () => connected ? loadCrew() : { members: [...demoCrew.members], entries: [...demoCrew.entries] },
    enabled: mode !== null,
  });
  const today = todayInKolkata();
  const [marks, setMarks] = useState<Record<string, CrewAttendance>>({});
  // Attendance by voice: names and half/absent words fill the marks; the mistri still reviews and confirms (rule 3).
  const [heardNote, setHeardNote] = useState<string | null>(null);
  const listen = useListen(language, (text) => {
    const heard = crewMarksFromSpeech(text, query.data?.members ?? []);
    const count = Object.keys(heard).length;
    const note = count ? t('attendanceHeard', { count }) : t('attendanceNone');
    setHeardNote(note);
    speak(note, language);
    if (count) setMarks((current) => ({ ...current, ...heard }));
  });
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
  const money = (paise: number) => formatMoney(paise, language);

  if (!data) return <Screen edges={['top', 'bottom']}>
    <TopBar title={t('team')} onBack={() => router.back()} />
    {query.isError ? <Notice tone="red"><Txt>{t('loadFailed')}</Txt></Notice> : <Txt>{t('loading')}</Txt>}
  </Screen>;

  const balances = crewBalances(data);
  const saved = crewMarks(data, today);
  const members = data.members.filter((member) => !member.archived);
  const nameOf = (id: string) => data.members.find((member) => member.id === id)?.name ?? '';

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

  async function addMember() {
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
    if (pending.items[0].kind === 'work') count('team_day');
    snackbar.show(pending.items[0].kind === 'payment' ? t('memberPaid') : t('teamSaved'));
    setPending(null);
    setMarks({});
    setPaying(null);
    setPayAmount('');
  }

  if (pending) {
    const total = pending.items.reduce((sum, item) => sum + item.amount, 0);
    return <Screen edges={['top', 'bottom']} bottomSpace={32}>
      <TopBar title={pending.title} onBack={() => setPending(null)} />
      <Txt variant="small">{formatDay(today, language, today)}</Txt>
      <Card>
        {pending.items.map((item) => <AmountRow key={item.memberId}
          label={nameOf(item.memberId) + (item.attendance ? ' · ' + t(item.attendance) : '')} value={money(item.amount)} />)}
        <AmountRow last strong label={t(pending.items[0].kind === 'payment' ? 'teamPaid' : 'totalEarned')} value={money(total)} />
      </Card>
      {failed && <Notice tone="red"><Txt>{t('storageFailed')}</Txt></Notice>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} disabled={busy} onPress={() => setPending(null)} />
        <Button label={t('confirm')} style={{ flex: 2 }} disabled={busy} onPress={() => void confirm()} />
      </View>
      <Txt variant="small" style={{ textAlign: 'center' }}>{t('nothingSavedYet')}</Txt>
    </Screen>;
  }

  const attendance = [{ value: 'full' as const, label: t('full') }, { value: 'half' as const, label: t('half') },
    { value: 'absent' as const, label: t('absent') }];

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('team')} onBack={() => router.back()} />
    <Txt variant="small">{t('teamIntro')}</Txt>
    {failed && <Notice tone="red"><Txt>{t('storageFailed')}</Txt></Notice>}
    {invalid && <Notice tone="red"><Txt>{t('invalid')}</Txt></Notice>}
    {!members.length && <Notice tone="grey"><Txt>{t('teamEmpty')}</Txt></Notice>}
    {members.length > 0 && <Txt variant="heading">{t('markToday')} · {formatDay(today, language, today)}</Txt>}
    {members.length > 0 && <View style={{ gap: 6 }}>
      <Button variant="mic" icon={Mic} label={t(listen.listening ? 'listeningTitle' : 'speakAttendance')} disabled={listen.listening}
        onPress={() => { setHeardNote(null); void listen.start(); }} />
      <Txt variant="small">{listen.transcript || heardNote || t('speakAttendanceHint')}</Txt>
      {listen.error && <Notice tone="red"><Txt>{t(listen.error)}</Txt></Notice>}
    </View>}
    {members.map((member) => {
      const row = balances[member.id];
      const done = saved[member.id];
      return <Card key={member.id}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={member.name} />
          <View style={{ flex: 1 }}>
            <Txt variant="bodyStrong" numberOfLines={1}>{member.name}</Txt>
            {member.rate > 0 && <Txt variant="small">{money(member.rate)} / {t('full')}</Txt>}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt variant="small">{t('teamPending')}</Txt>
            <Txt variant="amountM" style={row.pending > 0 && { color: colors.primary }}>{money(Math.max(0, row.pending))}</Txt>
          </View>
        </View>
        <Txt variant="small">{t('teamEarned')} {money(row.earned)} · {t('teamPaid')} {money(row.paid)} · {t('daysWorked')} {row.days}</Txt>
        {done ? <Notice tone="settled"><Txt>{t(done)} ✓</Txt></Notice>
          : <Choice label={member.name} columns={3} options={attendance} value={marks[member.id] ?? ''}
            onChange={(value) => setMarks((current) => ({ ...current, [member.id]: value }))} />}
        {paying === member.id
          ? <View style={{ gap: 8 }}>
            <Field label={t('payAmount')} keyboardType="decimal-pad" value={payAmount} onChangeText={setPayAmount} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setPaying(null)} />
              <Button label={t('review')} style={{ flex: 1 }} onPress={() => reviewPay(member.id)} />
            </View>
          </View>
          : <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button stacked variant="quick" icon={Wallet} label={t('payMember')} style={{ flex: 1 }}
              onPress={() => { setPaying(member.id); setPayAmount(''); }} />
            <Button stacked variant="whatsapp" icon={Share2} label={t('shareMember')} style={{ flex: 1 }}
              onPress={() => void Share.share({ message: crewShareText(data, member, diary?.profile.name ?? '', language) }).catch(() => undefined)} />
          </View>}
      </Card>;
    })}
    {members.length > 0 && <Button label={t('review')} disabled={!Object.keys(marks).length} onPress={reviewDay} />}
    {adding
      ? <Card>
        <Field label={t('memberName')} value={name} maxLength={80} onChangeText={setName} />
        <Field label={t('memberRate')} keyboardType="decimal-pad" value={rate} onChangeText={setRate} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setAdding(false)} />
          <Button label={t('addMember')} style={{ flex: 1 }} disabled={busy} onPress={() => void addMember()} />
        </View>
      </Card>
      : <Button variant="secondary" icon={UserPlus} label={t('addMember')} onPress={() => setAdding(true)} />}
  </Screen>;
}
