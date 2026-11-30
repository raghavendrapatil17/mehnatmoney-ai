import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Banknote, BriefcaseBusiness, CalendarDays, Check, ChevronRight, Clock, HandCoins, MessageCircleQuestion, Mic, PencilLine, PiggyBank,
  Repeat, Scale, Undo2, Wallet,
} from 'lucide-react-native';
import { cashInHand, savingsProgress } from '@core/money.ts';
import { overdueEmployers, reminderMessage, weekReply, weekSummary } from '@core/insights.ts';
import { whatsappLink } from '@core/share.ts';
import { Linking } from 'react-native';
import { AlarmClock, CloudOff, Landmark, MessageCircle, Volume2 } from 'lucide-react-native';
import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { scheduleUnpaid } from '@/lib/reminder';
import { cashReply } from '@core/reply.ts';
import { Logo } from '@/components/logo';
import { speak } from '@/lib/speech';
import { languageNames, languages, t } from '@core/i18n.ts';
import {
  daysBetween, lastUndoable, oldestUnpaid, periodSummary, repeatableYesterday, todayInKolkata, type DiaryData, type Employer,
} from '@core/demoLedger.ts';
import { formatDay, waitingFor } from '@core/dates.ts';
import { formatMoney, paiseToInput } from '@core/format.ts';
import { diaryDate } from '../../../../supabase/functions/_shared/diaryDates.ts';
import { openEntry } from '@/components/flash';
import { Avatar, Button, Card, Chip, Screen, Stat, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, radius } from '@/theme';

/** PRD screen 2: total pending as the hero, the microphone, and one-tap shortcuts per employer. */
export default function Home() {
  const { data, mode, busy, undo, setFlash, offline, waiting, uploadNow } = useDiary();
  const { language, setLanguage } = useLanguage();
  // A spoken "undo" opens this screen with the confirmation already showing.
  const { undo: undoRequested } = useLocalSearchParams<{ undo?: string }>();
  const [confirmUndo, setConfirmUndo] = useState(undoRequested === '1');
  const today0 = todayInKolkata();
  const late0 = data ? overdueEmployers(data, today0) : [];
  const lateKey = late0.map((item) => item.employer.id + item.days + ':' + item.due).join('|');
  // Tomorrow morning's unpaid-wages note always reflects the latest diary.
  useEffect(() => {
    void scheduleUnpaid(late0.map((item) => t('unpaidNotifyBody', {
      employer: item.employer.name, days: item.days, amount: formatMoney(item.due, language),
    }))).catch(() => undefined);
  }, [lateKey, language]);
  // The Sunday note opens the app and reads the week aloud.
  const opened = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (data && opened?.notification.request.content.data?.open === 'week') {
      speak(weekReply(language, weekSummary(data.entries, todayInKolkata())), language);
      void Notifications.clearLastNotificationResponseAsync?.();
    }
  }, [opened]);
  if (!data) return <Screen><Txt>{t('loading')}</Txt></Screen>;

  const money = (paise: number) => formatMoney(paise, language);
  const today = todayInKolkata();
  const month = today.slice(0, 7);
  const employers = data.employers.filter((employer) => !employer.archived);
  const pending = Object.values(data.balances).reduce((sum, balance) => sum + balance.pending, 0);
  const owing = Object.values(data.balances).filter((balance) => balance.pending > 0).length;
  const earned = periodSummary(data.entries, month).earned;
  const received = data.entries.filter((entry) => !entry.voided && entry.day.startsWith(month)
    && (entry.kind === 'payment' || entry.kind === 'advance')).reduce((sum, entry) => sum + entry.amount, 0);
  const last = lastUndoable(data.entries);
  const cash = cashInHand(data.entries);
  const week = weekSummary(data.entries, today);
  const late = overdueEmployers(data, today);
  const goal = savingsProgress(data.entries, month, data.profile.goal);
  const repeat = repeatableYesterday(data.entries, today, diaryDate('yesterday', today)!)
    .filter((entry) => entry.work!.attendance !== 'absent' && employers.some((employer) => employer.id === entry.employerId));
  const workedToday = new Set(data.entries.filter((entry) => entry.kind === 'work' && !entry.voided && entry.day === today)
    .map((entry) => entry.employerId));

  async function confirm() {
    if (last && await undo(last)) {
      setConfirmUndo(false);
      setFlash({ notice: 'undone' });
    }
  }

  return <Screen>
    <View style={styles.header}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
        <Logo size={44} />
        <View style={{ flex: 1 }}>
          <Txt variant="label" numberOfLines={1}>
            {data.profile.name ? t('greetingName', { name: data.profile.name }) : t(mode === 'connected' ? 'greeting' : 'demo')}
          </Txt>
          <Txt variant="heading" numberOfLines={1}>{t('myDiary')}</Txt>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('language')} onPress={() => setLanguage(languages[(languages.indexOf(language) + 1) % languages.length])} style={styles.langPill}>
        <Txt variant="bodyStrong">{languageNames[language]}</Txt>
      </Pressable>
    </View>

    {(offline || waiting > 0) && <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 10, alignItems: 'center',
      backgroundColor: colors.marigoldSoft, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 }}>
      <CloudOff color={colors.onMarigoldSoft} size={20} />
      <View style={{ flex: 1 }}>
        <Txt variant="label" style={{ color: colors.onMarigoldSoft }}>{offline ? t('offlineShort') : t('waitingUpload', { count: waiting })}</Txt>
        {offline && waiting > 0 && <Txt variant="label" style={{ color: colors.onMarigoldSoft, fontWeight: '700' }}>{t('waitingUpload', { count: waiting })}</Txt>}
      </View>
      {waiting > 0 && !offline && <Pressable accessibilityRole="button" onPress={uploadNow} hitSlop={8}>
        <Txt variant="bodyStrong" style={{ color: colors.primary }}>{t('uploadNow')}</Txt>
      </Pressable>}
    </View>}

    <View style={styles.hero}>
      <View>
        <Txt variant="label" style={{ color: colors.onPrimarySoft, fontSize: 15 }}>{t('totalPending')}</Txt>
        <Txt variant="amount" style={{ color: '#FFFFFF' }} accessibilityRole="header">{money(pending)}</Txt>
        <Txt variant="small" style={{ color: colors.onPrimarySoft }}>{owing ? t('fromEmployers', { count: owing }) : t('nothingPending')}</Txt>
      </View>
      <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.18)' }} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat inverse label={t('monthly')} value={money(earned)} />
        <Stat inverse label={t('receivedThisMonth')} value={money(received)} />
      </View>
    </View>

    <Button label={t('speakEntry')} icon={Mic} variant="mic" onPress={() => router.push('/voice')} style={styles.speak} />
    <Button label={t('manualEntry')} icon={PencilLine} variant="secondary" onPress={() => openEntry()} />

    {late.map((item) => <Card key={item.employer.id} style={{ backgroundColor: colors.dangerSoft, borderColor: '#F3C5C0' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[styles.squareIcon, { backgroundColor: '#FFFFFF', width: 48, height: 48 }]}><AlarmClock color={colors.brand} size={24} /></View>
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong" style={{ color: colors.dangerInk }}>{t('unpaidAlertTitle', { employer: item.employer.name, days: item.days })}</Txt>
          <Txt variant="amountM">{money(item.due)}</Txt>
        </View>
      </View>
      <Button label={t('sendReminder')} icon={MessageCircle} variant="whatsapp"
        onPress={() => void Linking.openURL(whatsappLink(reminderMessage(language, item, data.profile.name, today)))} />
    </Card>)}

    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt variant="heading">{t('thisWeek')}</Txt>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => speak(weekReply(language, week), language)}
          style={{ flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 40 }}>
          <Volume2 color={colors.primary} size={20} /><Txt variant="bodyStrong" style={{ color: colors.primary }}>{t('hearWeek')}</Txt>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {([['daysWorked', String(week.days)], ['earnedAmount', money(week.earned)], ['received', money(week.received)], ['expense', money(week.spent)]] as const)
          .map(([key, value]) => <Stat key={key} label={t(key)} value={value} style={{ flexBasis: '47%' }} />)}
      </View>
    </Card>

    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[styles.squareIcon, { backgroundColor: colors.brandSoft, width: 48, height: 48 }]}><Wallet color={colors.brand} size={24} /></View>
        <View style={{ flex: 1 }}>
          <Txt variant="label">{t('moneyInHand')}</Txt>
          <Txt variant="amountM" style={[{ fontSize: 28, lineHeight: 34 }, cash.inHand < 0 && { color: colors.danger }]}>
            {(cash.inHand < 0 ? '− ' : '') + money(Math.abs(cash.inHand))}</Txt>
          <Txt variant="small">{t('moneyInHandNote', { received: money(cash.received), spent: money(cash.spent) })}</Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button stacked variant="quick" icon={Wallet} label={t('spendButton')} style={{ flex: 1 }} onPress={() => router.push('/spend')} />
        <Button stacked variant="quick" icon={MessageCircleQuestion} label={t('askMoney')} style={{ flex: 1 }}
          onPress={() => speak(cashReply(language, cash, goal.goal ? goal : undefined), language)} />
      </View>
    </Card>

    <Pressable accessibilityRole="button" onPress={() => router.push('/settings')}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={[styles.squareIcon, { backgroundColor: colors.marigoldSoft, width: 48, height: 48 }]}><PiggyBank color={colors.onMarigoldSoft} size={24} /></View>
          <View style={{ flex: 1 }}>
            <Txt variant="label">{t(goal.goal ? 'savingsGoal' : 'setGoal')}</Txt>
            <Txt variant="bodyStrong">{goal.goal ? t('goalProgress', { saved: money(Math.max(goal.saved, 0)), goal: money(goal.goal) }) : t('noGoal')}</Txt>
          </View>
          <ChevronRight color={colors.muted} size={20} />
        </View>
        {goal.goal > 0 && <>
          <View style={styles.track}><View style={[styles.fill, { width: `${goal.percent}%`, backgroundColor: goal.reached ? colors.settled : colors.marigold }]} /></View>
          <Txt variant="small">{(goal.reached ? t('goalReached') : t('goalLeft', { amount: money(goal.left) })) + ' · ' + goal.percent + '%'}</Txt>
        </>}
      </Card>
    </Pressable>

    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {([['/calendar', CalendarDays, 'calendar'], ['/summary', PiggyBank, 'spendingThisMonth'], ['/compare', Scale, 'compare'], ['/schemes', Landmark, 'schemes']] as const)
        .map(([to, Icon, key]) => <Pressable key={to} accessibilityRole="button" onPress={() => router.push(to)} style={styles.quickLink}>
          <View style={styles.quickIcon}><Icon color={colors.primary} size={20} /></View>
          <Txt variant="label" style={{ color: colors.ink, textAlign: 'center' }}>{t(key)}</Txt>
        </Pressable>)}
    </View>

    {repeat.map((entry) => {
      const employer = employers.find((item) => item.id === entry.employerId)!;
      const work = entry.work!;
      return <Card key={entry.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={[styles.squareIcon, { backgroundColor: colors.marigoldSoft }]}><Repeat color={colors.onMarigoldSoft} size={22} /></View>
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong">{t('sameAsYesterdayFor', { employer: employer.name })}</Txt>
          <Txt variant="small">{t('sameAsYesterdayHint', { attendance: t(work.attendance), rate: money(work.rate) })}</Txt>
        </View>
        <Button label={t('recordIt')} variant="quick" style={{ minHeight: 48, paddingHorizontal: 14 }}
          onPress={() => openEntry({ kind: 'work', employerId: employer.id, attendance: work.attendance,
            amount: paiseToInput(work.rate), overtime: work.overtime ? paiseToInput(work.overtime) : '' })} />
      </Card>;
    })}

    <View style={styles.sectionHead}>
      <Txt variant="heading" accessibilityRole="header">{t('employers')}</Txt>
      <Pressable accessibilityRole="link" onPress={() => router.push('/employers')} hitSlop={10}>
        <Txt variant="bodyStrong" style={{ color: colors.primary }}>{t('seeAll')}</Txt>
      </Pressable>
    </View>

    {employers.length === 0 && <Card>
      <Txt>{t('emptyEmployers')}</Txt>
      <Button label={t('addEmployer')} onPress={() => router.push('/employer/new')} />
    </Card>}
    {employers.map((employer) => <EmployerCard key={employer.id} employer={employer} worked={workedToday.has(employer.id)}
      data={data} today={today} money={money} />)}

    {last && !confirmUndo && <Button label={t('undo')} icon={Undo2} variant="secondary" onPress={() => setConfirmUndo(true)} />}
    {last && confirmUndo && <Card>
      <Txt variant="heading">{t('confirmVoid')}</Txt>
      <Txt>{t(last.kind)} · {money(last.amount)} · {formatDay(last.day, language, today)}</Txt>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={t('cancel')} variant="secondary" onPress={() => setConfirmUndo(false)} style={{ flex: 1 }} />
        <Button label={t('confirm')} disabled={busy} onPress={() => void confirm()} style={{ flex: 2 }} />
      </View>
    </Card>}
  </Screen>;
}

/** One employer: balance, how long the oldest day has waited, and three one-tap shortcuts. */
function EmployerCard({ employer, worked, data, today, money }: {
  employer: Employer; worked: boolean; data: DiaryData; today: string; money: (paise: number) => string;
}) {
  const balance = data.balances[employer.id] ?? { pending: 0, advance: 0 };
  const oldest = oldestUnpaid(data.dues, employer.id);
  const late = oldest ? daysBetween(oldest.day, today) > 7 : false;
  return <Card>
    <Pressable accessibilityRole="button" onPress={() => router.push(`/employer/${employer.id}`)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Avatar name={employer.name} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="heading">{employer.name}</Txt>
        {worked ? <Chip tone="settled" icon={Check} label={t('todayRecorded')} />
          : oldest ? <Chip tone={late ? 'red' : 'grey'} icon={Clock} label={t('unpaidSince', { ago: waitingFor(oldest.day, today) })} /> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Txt variant="label">{t(balance.advance ? 'advanceHeld' : 'pending')}</Txt>
        <Txt variant="amountM">{money(balance.advance || balance.pending)}</Txt>
      </View>
    </Pressable>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button stacked variant="quick" icon={BriefcaseBusiness} label={t('workedToday')} disabled={worked} style={{ flex: 1 }}
        onPress={() => openEntry({ kind: 'work', employerId: employer.id })} />
      <Button stacked variant="quick" icon={Banknote} label={t('gotPaid')} style={{ flex: 1 }}
        onPress={() => openEntry({ kind: 'payment', employerId: employer.id })} />
      <Button stacked variant="quick" icon={HandCoins} label={t('advance')} style={{ flex: 1 }}
        onPress={() => openEntry({ kind: 'advance', employerId: employer.id })} />
    </View>
  </Card>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  track: { height: 12, borderRadius: 6, backgroundColor: colors.ground, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 6 },
  quickLink: {
    flexBasis: '47%', flexGrow: 1, minHeight: 92, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', gap: 6, padding: 6,
  },
  quickIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  langPill: { minHeight: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, justifyContent: 'center' },
  hero: { backgroundColor: colors.primary, borderRadius: radius.hero, padding: 20, gap: 14 },
  speak: { minHeight: 64 },
  squareIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 },
});
