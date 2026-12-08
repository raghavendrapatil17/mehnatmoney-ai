import { useEffect, useRef, useState } from 'react';
import { useSnackbar } from '@/components/snackbar';
import { DatePickButton } from '@/components/date-pick';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, Banknote, Check, HandCoins, Mic, PencilLine, ShoppingBasket, Volume2 } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { todayInKolkata } from '@core/demoLedger.ts';
import { formatDay } from '@core/dates.ts';
import { formatMoney } from '@core/format.ts';
import { buildLoan, loanBalances, partyKey, totalOwed, type LoanFields } from '@core/loans.ts';
import { readAnswer } from '@core/yesNo.ts';
import type { EntryDraft } from '@core/diaryApi.ts';
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates.ts';
import { AmountRow, Button, Card, Chip, Field, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { newId } from '@/lib/supabase';
import { speak, stopSpeaking } from '@/lib/speech';
import { useListen } from '@/lib/useListen';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, fonts, radius } from '@/theme';

/** Udhaar taken from a person or shop, and paid back; always confirmed before saving (rule 3). Never an employer's money. */
export default function Loans() {
  const params = useLocalSearchParams<{ voice?: string; prefill?: string; replaces?: string }>();
  const spoken: LoanFields | undefined = params.voice ? JSON.parse(params.voice) : undefined;
  // A failed upload opened again to fix: fills the form only.
  const filled: LoanFields | undefined = params.prefill ? JSON.parse(params.prefill) : undefined;
  const { data, busy, saveEntry, setFlash, discardFailed } = useDiary();
  const snackbar = useSnackbar();
  const { language } = useLanguage();
  const today = todayInKolkata();
  const yesterday = diaryDate('yesterday', today)!;
  const start = spoken ?? filled;
  const [repay, setRepay] = useState(start?.repay ?? false);
  const [party, setParty] = useState(start?.party ?? '');
  const [goods, setGoods] = useState(start?.goods ?? false);
  const [amount, setAmount] = useState(start?.amount ?? '');
  const [day, setDay] = useState(start?.day && start.day <= today ? start.day : today);
  const [problem, setProblem] = useState<'invalid' | 'name' | null>(null);
  const [draft, setDraft] = useState<EntryDraft | null>(() => {
    if (!spoken?.amount || !spoken.party) return null;
    const built = buildLoan({ ...spoken, today, voice: true, newId });
    return typeof built === 'string' ? null : built;
  });
  const money = (paise: number) => formatMoney(paise, language);
  const label = (current: EntryDraft) => t(current.goods ? 'borrowGoods' : current.kind);
  const facts = (current: EntryDraft) => [label(current), current.party, money(current.amount), formatDay(current.day, language)].join('. ');
  const balances = data ? loanBalances(data.entries) : [];
  const owedTo = (name: string) => balances.find((line) => partyKey(line.party) === partyKey(name))?.owed ?? 0;

  async function confirm(current: EntryDraft) {
    stopSpeaking();
    const saved = await saveEntry(current);
    if (!saved) return;
    if (params.replaces) await discardFailed(params.replaces);
    const left = loanBalances(saved.entries).find((line) => partyKey(line.party) === partyKey(current.party ?? ''))?.owed ?? 0;
    const reply = t('replyLoan', { name: current.party, amount: money(Math.max(left, 0)) });
    speak(reply, language);
    setFlash({ reply });
    router.back();
    snackbar.show(t('entrySaved'), { label: t('undoAction'), onPress: () => router.push({ pathname: '/', params: { undo: '1' } }) });
  }

  function cancel() {
    stopSpeaking();
    setFlash({ notice: 'notSaved' });
    router.back();
  }

  // Spoken confirmation: after tapping "Answer by voice", only a clear "haan" saves.
  const answer = useListen(language, (text) => {
    const reply = readAnswer(text);
    if (!draft || !reply) return speak(t('answerUnclear'), language);
    if (reply === 'yes') void confirm(draft);
    else if (reply === 'no') cancel();
    else setDraft(null);
  });

  // A voice draft is read aloud once.
  const spokenFor = useRef<string | null>(null);
  useEffect(() => {
    if (draft?.source === 'voice' && spokenFor.current !== draft.id) {
      spokenFor.current = draft.id;
      speak(facts(draft) + '. ' + t('confirmQuestion'), language);
    }
  });

  if (!data) return <Screen><Txt>{t('loading')}</Txt></Screen>;

  function review() {
    const built = buildLoan({ party, amount, day, repay, goods, today, voice: Boolean(spoken), newId });
    setProblem(typeof built === 'string' ? built : null);
    if (typeof built !== 'string') setDraft(built);
  }

  if (draft?.party) {
    const taking = draft.kind === 'borrow';
    const after = owedTo(draft.party) + (taking ? draft.amount : -draft.amount);
    const Icon = taking ? ArrowDownLeft : ArrowUpRight;
    return <Screen edges={['top', 'bottom']} bottomSpace={32}>
      <TopBar title={t('checkTitle')} onBack={() => setDraft(null)}
        right={draft.source === 'voice' ? <Chip tone="marigold" icon={Volume2} label={t('readingAloud')} /> : undefined} />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={[styles.icon, { backgroundColor: taking ? colors.marigoldSoft : colors.settledSoft }]}>
            <Icon color={taking ? colors.onMarigoldSoft : colors.settled} size={26} /></View>
          <View style={{ flex: 1 }}>
            <Txt variant="heading">{draft.party}</Txt>
            <Txt variant="small">{formatDay(draft.day, language, today)}</Txt>
          </View>
          <Chip tone={taking ? 'marigold' : 'settled'} label={label(draft)} />
        </View>
        <View style={{ backgroundColor: colors.ground, borderRadius: 18, paddingHorizontal: 16 }}>
          <AmountRow label={t('loanAmount').replace(' (₹)', '')} value={money(draft.amount)} />
          <AmountRow last strong label={t('loanOwedAfter', { name: draft.party })} value={money(Math.max(after, 0))} />
        </View>
        {draft.goods && <Txt variant="small">{t('loanGoodsNote')}</Txt>}
      </Card>
      {draft.source === 'voice' && <Button variant="secondary" icon={Mic} disabled={busy || answer.listening}
        label={t(answer.listening ? 'listeningAnswer' : 'confirmByVoice')} onPress={() => { stopSpeaking(); void answer.start(); }} />}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={t('edit')} icon={PencilLine} variant="secondary" style={{ flex: 1 }} onPress={() => setDraft(null)} />
        <Button label={t('confirm')} icon={Check} style={{ flex: 2 }} disabled={busy} onPress={() => void confirm(draft)} />
      </View>
      <Button label={t('read')} icon={Volume2} variant="ghost" onPress={() => speak(facts(draft), language)} />
      <Button label={t('cancel')} variant="ghost" onPress={cancel} />
      <Txt variant="small" style={{ textAlign: 'center' }}>{t('nothingSavedYet')}</Txt>
    </Screen>;
  }

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('loansTitle')} onBack={() => router.back()} />
    <Notice tone="marigold" icon={HandCoins}><Txt>{t('loansHint')}</Txt></Notice>
    <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={t('loansTitle')}>
      {([false, true] as const).map((value) => {
        const Icon = value ? ArrowUpRight : ArrowDownLeft;
        return <Pressable key={String(value)} accessibilityRole="radio" accessibilityState={{ selected: repay === value }}
          onPress={() => setRepay(value)} style={[styles.choice, repay === value && styles.selected]}>
          <Icon color={repay === value ? colors.primary : colors.inkSoft} size={20} />
          <Text style={styles.label}>{t(value ? 'repay' : 'borrow')}</Text>
        </Pressable>;
      })}
    </View>
    {!repay && <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={t('loanTakenAs')}>
      <Txt variant="bodyStrong">{t('loanTakenAs')}</Txt>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([false, true] as const).map((value) => {
          const Icon = value ? ShoppingBasket : Banknote;
          return <Pressable key={String(value)} accessibilityRole="radio" accessibilityState={{ selected: goods === value }}
            onPress={() => setGoods(value)} style={[styles.choice, { minHeight: 56 }, goods === value && styles.selected]}>
            <Icon color={goods === value ? colors.primary : colors.inkSoft} size={20} />
            <Text style={styles.label}>{t(value ? 'loanGoods' : 'loanCash')}</Text>
          </Pressable>;
        })}
      </View>
      {goods && <Txt variant="small">{t('loanGoodsNote')}</Txt>}
    </View>}
    <Field label={t('loanWho')} value={party} onChangeText={setParty} maxLength={80} autoCorrect={false} />
    {balances.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {balances.slice(0, 6).map((line) => {
        const selected = partyKey(party) === partyKey(line.party);
        return <Pressable key={line.party} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setParty(line.party)}
          style={[styles.pill, selected && styles.selected]}><Text style={styles.label}>{line.party}</Text></Pressable>;
      })}
    </View>}
    <Field label={t('loanAmount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
    <View style={{ gap: 8 }}>
      <Txt variant="bodyStrong">{t('date')}</Txt>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[...new Set([today, yesterday, day])].map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: day === value }}
          onPress={() => setDay(value)} style={[styles.day, day === value && styles.selected]}>
          <Text style={styles.label}>{formatDay(value, language, today)}</Text>
        </Pressable>)}
      </View>
      <DatePickButton value={day} today={today} onChange={setDay} />
    </View>
    {problem && <Notice tone="red"><Txt>{t(problem === 'name' ? 'nameInvalid' : 'invalid')}</Txt></Notice>}
    <Button label={t('review')} onPress={review} />

    <Card>
      <Txt variant="heading">{t('loanBalancesTitle')}</Txt>
      {!balances.length ? <Txt>{t('loanNone')}</Txt> : <>
        <Txt variant="bodyStrong">{t('loanTotal', { amount: money(totalOwed(data.entries)) })}</Txt>
        {balances.map((line, index) => <View key={line.party} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52,
          borderTopWidth: index ? 1 : 0, borderTopColor: colors.line }}>
          <View style={{ flex: 1 }}>
            <Txt variant="bodyStrong">{line.party}</Txt>
            <Txt variant="small">{formatDay(line.last, language, today)}</Txt>
          </View>
          <Txt variant="bodyStrong" style={{ color: line.owed > 0 ? colors.ink : colors.settled, textAlign: 'right', flexShrink: 1 }}>
            {line.owed > 0 ? t('loanOwes', { amount: money(line.owed) }) : line.owed === 0 ? t('loanPaidOff') : t('loanPaidExtra', { amount: money(-line.owed) })}
          </Txt>
        </View>)}
      </>}
      <Txt variant="small">{t('loanNote')}</Txt>
    </Card>
  </Screen>;
}

const styles = StyleSheet.create({
  icon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  choice: {
    flex: 1, minHeight: 64, borderRadius: radius.control, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6,
  },
  pill: { minHeight: 44, borderRadius: 22, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card, paddingHorizontal: 14, justifyContent: 'center' },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  label: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 19, color: colors.ink, textAlign: 'center' },
  day: {
    flex: 1, minHeight: 52, borderRadius: radius.control, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center',
  },
});
