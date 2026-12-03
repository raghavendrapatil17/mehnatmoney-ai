import { useEffect, useRef, useState } from 'react';
import { count } from '@/lib/usage';
import { useSnackbar } from '@/components/snackbar';
import { DatePickButton } from '@/components/date-pick';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, Mic, PencilLine, Volume2, Wallet } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { expenseCategories, todayInKolkata, type ExpenseCategory } from '@core/demoLedger.ts';
import { formatDay } from '@core/dates.ts';
import { formatMoney } from '@core/format.ts';
import { buildSpend, cashInHand, type SpendFields } from '@core/money.ts';
import { cashReply } from '@core/reply.ts';
import { readAnswer } from '@core/yesNo.ts';
import type { EntryDraft } from '@core/diaryApi.ts';
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates.ts';
import { categoryStyle } from '@/components/categories';
import { AmountRow, Button, Card, Chip, Field, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { newId } from '@/lib/supabase';
import { speak, stopSpeaking } from '@/lib/speech';
import { useListen } from '@/lib/useListen';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, fonts, radius } from '@/theme';

/** The worker's own spending: what it was for and how much, always confirmed before saving (rule 3). */
export default function Spend() {
  const params = useLocalSearchParams<{ voice?: string; prefill?: string; replaces?: string; income?: string }>();
  const spoken: SpendFields | undefined = params.voice ? JSON.parse(params.voice) : undefined;
  // Money added (savings, family, cash in hand) uses the same form and confirm screen as spending.
  const income = params.income === '1' || Boolean(spoken?.income);
  // From a photo of a bill: fills the form only; the worker still reviews and confirms.
  const filled: SpendFields | undefined = params.prefill ? JSON.parse(params.prefill) : undefined;
  const { data, busy, saveEntry, setFlash, discardFailed } = useDiary();
  const snackbar = useSnackbar();
  const { language } = useLanguage();
  const today = todayInKolkata();
  const yesterday = diaryDate('yesterday', today)!;
  const [category, setCategory] = useState<ExpenseCategory | ''>(spoken?.category ?? filled?.category ?? '');
  const [amount, setAmount] = useState(spoken?.amount ?? filled?.amount ?? '');
  const [day, setDay] = useState(spoken?.day ?? (filled?.day && filled.day <= today ? filled.day : today));
  const [invalid, setInvalid] = useState(false);
  const [draft, setDraft] = useState<EntryDraft | null>(() => {
    if (!spoken?.amount) return null;
    const built = buildSpend({ ...spoken, income, today, voice: true, newId });
    return built === 'invalid' ? null : built;
  });
  const money = (paise: number) => formatMoney(paise, language);
  const facts = (current: EntryDraft) =>
    [t(income ? 'income' : 'expense'), t('cat_' + (current.category ?? 'other')), money(current.amount), formatDay(current.day, language)].join('. ');

  async function confirm(current: EntryDraft) {
    stopSpeaking();
    const saved = await saveEntry(current);
    if (!saved) return;
    count(income ? 'money_added' : 'spend_added');
    if (params.replaces) await discardFailed(params.replaces);
    const reply = t('replySaved') + ' ' + cashReply(language, cashInHand(saved.entries));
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
    const built = buildSpend({ amount, category, day, income, today, voice: Boolean(spoken), newId });
    setInvalid(built === 'invalid');
    if (built !== 'invalid') setDraft(built);
  }

  if (draft) {
    const style = categoryStyle[draft.category ?? 'other'];
    const after = cashInHand(data.entries).inHand + (income ? draft.amount : -draft.amount);
    return <Screen edges={['top', 'bottom']} bottomSpace={32}>
      <TopBar title={t('checkTitle')} onBack={() => setDraft(null)}
        right={draft.source === 'voice' ? <Chip tone="marigold" icon={Volume2} label={t('readingAloud')} /> : undefined} />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={[styles.icon, { backgroundColor: style.bg }]}><style.icon color={style.fg} size={26} /></View>
          <View style={{ flex: 1 }}>
            <Txt variant="heading">{income ? t(draft.category === 'family' ? 'incomeFamily' : 'incomeOther') : t('cat_' + (draft.category ?? 'other'))}</Txt>
            <Txt variant="small">{formatDay(draft.day, language, today)}</Txt>
          </View>
          <Chip tone={income ? 'settled' : 'red'} label={t(income ? 'income' : 'expense')} />
        </View>
        <View style={{ backgroundColor: colors.ground, borderRadius: 18, paddingHorizontal: 16 }}>
          <AmountRow label={t(income ? 'income' : 'expense')} value={(income ? '+ ' : '− ') + money(draft.amount)} />
          <AmountRow last strong label={t('inHandAfter')} value={(after < 0 ? '− ' : '') + money(Math.abs(after))} />
        </View>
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
    <TopBar title={t(income ? 'addMoney' : 'spendTitle')} onBack={() => router.back()} />
    <Notice tone={income ? 'settled' : 'marigold'} icon={Wallet}><Txt>{t(income ? 'addMoneyHint' : 'spendHint')}</Txt></Notice>
    <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={t('spendWhat')}>
      <Txt variant="bodyStrong">{t(income ? 'addMoney' : 'spendWhat')}</Txt>
      <View style={styles.grid}>
        {(income ? (['family', 'other'] as const) : expenseCategories).map((item) => {
          const style = categoryStyle[item];
          const selected = category === item;
          return <Pressable key={item} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setCategory(item)}
            style={[styles.category, selected && styles.selected]}>
            <View style={[styles.round, { backgroundColor: style.bg }]}><style.icon color={style.fg} size={20} /></View>
            <Text style={styles.label} numberOfLines={2}>{income ? t(item === 'family' ? 'incomeFamily' : 'incomeOther') : t('cat_' + item)}</Text>
          </Pressable>;
        })}
      </View>
    </View>
    <Field label={t(income ? 'incomeAmount' : 'spendAmount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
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
    {invalid && <Notice tone="red"><Txt>{t('invalid')}</Txt></Notice>}
    <Button label={t('review')} onPress={review} />
  </Screen>;
}

const styles = StyleSheet.create({
  icon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  category: {
    width: '23.5%', minHeight: 92, borderRadius: radius.control, borderWidth: 2, borderColor: 'transparent', backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', gap: 4, padding: 4,
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 16, color: colors.ink, textAlign: 'center' },
  day: {
    flex: 1, minHeight: 52, borderRadius: radius.control, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center',
  },
});
