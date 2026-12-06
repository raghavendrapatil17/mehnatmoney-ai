import { Pressable, StyleSheet, View } from 'react-native';
import { count } from '@/lib/usage';
import { router } from 'expo-router';
import { Search, Camera, CalendarDays, ChevronRight, DatabaseBackup, HandCoins, MessageCircleQuestion, PiggyBank, Scale, Users, Wallet } from 'lucide-react-native';
import { advancePlan } from '@core/wages.ts';
import { InsightsCard } from '@/components/insights';
import { daysText, financialYear, monthlyReportHtml, weekReply, weekSummary, yearIncome, yearIncomeHtml } from '@core/insights.ts';
import { shareStatement } from '@/lib/statement';
import { formatMonth, shiftMonth } from '@core/format.ts';
import { FileText, Landmark } from 'lucide-react-native';
import { useState } from 'react';
import { Choice } from '@/components/ui';
import { Volume2 } from 'lucide-react-native';
import { Stat } from '@/components/ui';
import { t } from '@core/i18n.ts';
import { todayInKolkata } from '@core/demoLedger.ts';
import { formatDay } from '@core/dates.ts';
import { formatMoney } from '@core/format.ts';
import { cashInHand, savingsProgress, spendingSummary } from '@core/money.ts';
import { cashReply } from '@core/reply.ts';
import { totalOwed } from '@core/loans.ts';
import { categoryStyle } from '@/components/categories';
import { Button, Card, Screen, TopBar, Txt } from '@/components/ui';
import { speak } from '@/lib/speech';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

/** The Money tab: money in hand, the savings goal, this month's spending by category, and recent spending. */
export default function Money() {
  const { data } = useDiary();
  const { language } = useLanguage();
  if (!data) return <Screen><Txt>{t('loading')}</Txt></Screen>;
  const money = (paise: number) => formatMoney(paise, language);
  const today = todayInKolkata();
  const month = today.slice(0, 7);
  const cash = cashInHand(data.entries);
  const goal = savingsProgress(data.entries, month, data.profile.goal);
  const spending = spendingSummary(data.entries, month);
  const advances = data.employers.filter((employer) => !employer.archived && (data.balances[employer.id]?.advance ?? 0) > 0)
    .map((employer) => ({ employer, advance: data.balances[employer.id].advance, plan: advancePlan(data.balances[employer.id].advance, employer.advanceCut) }));
  const week = weekSummary(data.entries, today);
  const owed = totalOwed(data.entries);
  const reportMonths = [0, 1, 2].map((back) => shiftMonth(month, -back));
  const recent = data.entries.filter((entry) => (entry.kind === 'expense' || entry.kind === 'income') && !entry.voided).slice(-8).reverse();

  return <Screen>
    <TopBar title={t('moneyTab')} />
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
        <Button stacked variant="quick" icon={HandCoins} label={t('addMoney')} style={{ flex: 1 }}
          onPress={() => router.push({ pathname: '/spend', params: { income: '1' } })} />
        <Button stacked variant="quick" icon={MessageCircleQuestion} label={t('askMoney')} style={{ flex: 1 }}
          onPress={() => speak(cashReply(language, cash, goal.goal ? goal : undefined), language)} />
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/loans')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, backgroundColor: colors.ground, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
        <Scale color={colors.primary} size={20} />
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong">{t('loansTitle')}</Txt>
          {owed > 0 && <Txt variant="small">{t('loanTotal', { amount: money(owed) })}</Txt>}
        </View>
        <ChevronRight color={colors.muted} size={20} />
      </Pressable>
    </Card>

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

    <InsightsCard data={data} today={today} language={language} />
    <MonthlyReport months={reportMonths} onShare={(chosen) => { count('report_made'); void shareStatement(monthlyReportHtml(data, chosen, language, data.profile, today)); }} />
    <IncomeProof />
    {advances.length > 0 && <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <HandCoins color={colors.primary} size={20} />
        <Txt variant="heading" accessibilityRole="header">{t('advanceRepaying')}</Txt>
      </View>
      {advances.map(({ employer, advance, plan }) => <Pressable key={employer.id} accessibilityRole="button"
        onPress={() => router.push({ pathname: '/employer/[id]', params: { id: employer.id } })}
        style={{ backgroundColor: colors.ground, borderRadius: 12, padding: 12, gap: 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Txt variant="bodyStrong" style={{ flex: 1 }}>{employer.name}</Txt><Txt variant="bodyStrong">{money(advance)}</Txt>
        </View>
        {plan && <Txt variant="small">{t('advancePlanText', { left: money(plan.left), days: plan.days, cut: money(plan.cut) })}</Txt>}
      </Pressable>)}
    </Card>}

    <Txt variant="heading" accessibilityRole="header">{t('moreTools')}</Txt>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button stacked variant="quick" icon={Users} label={t('team')} style={{ flex: 1 }} onPress={() => router.push('/team')} />
      <Button stacked variant="quick" icon={Scale} label={t('rightsTitle')} style={{ flex: 1 }} onPress={() => router.push('/rights')} />
    </View>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button stacked variant="quick" icon={Camera} label={t('scanPhoto')} style={{ flex: 1 }} onPress={() => router.push('/scan')} />
      <Button stacked variant="quick" icon={DatabaseBackup} label={t('backup')} style={{ flex: 1 }} onPress={() => router.push('/backup')} />
    </View>
    <Button variant="quick" icon={Search} label={t('historyTitle')} onPress={() => router.push('/history')} />

    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/settings', params: { section: 'money' } })}>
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

    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt variant="heading">{t('spendingThisMonth')}</Txt>
        <Txt variant="amountM">{money(spending.total)}</Txt>
      </View>
      {spending.total === 0 ? <Txt variant="small">{t('noSpending')}</Txt> : spending.byCategory.map(([category, amount]) => {
        const style = categoryStyle[category];
        return <View key={category} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={[styles.round, { backgroundColor: style.bg }]}><style.icon color={style.fg} size={18} /></View>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt variant="bodyStrong">{t('cat_' + category)}</Txt><Txt variant="bodyStrong">{money(amount)}</Txt>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { backgroundColor: style.bar, width: `${Math.max(4, Math.round(amount * 100 / spending.total))}%` }]} />
            </View>
          </View>
        </View>;
      })}
    </Card>

    {recent.length > 0 && <Card style={{ gap: 0 }}>
      <Txt variant="heading" style={{ marginBottom: 6 }}>{t('history')}</Txt>
      {recent.map((entry, index) => {
        const style = categoryStyle[entry.category ?? 'other'];
        return <View key={entry.id} style={[styles.row, index < recent.length - 1 && styles.rowLine]}>
          <View style={[styles.round, { backgroundColor: style.bg }]}><style.icon color={style.fg} size={18} /></View>
          <View style={{ flex: 1 }}>
            <Txt variant="bodyStrong">{entry.kind === 'income' ? t('income') + ' · ' + t(entry.category === 'family' ? 'incomeFamily' : 'incomeOther') : t('cat_' + (entry.category ?? 'other'))}</Txt>
            <Txt variant="small">{formatDay(entry.day, language, today)}{entry.sample ? ' · ' + t('sample') : ''}</Txt>
          </View>
          <Txt variant="bodyStrong" style={entry.kind === 'income' ? { color: colors.settled } : undefined}>{entry.kind === 'income' ? '+ ' : '− '}{money(entry.amount)}</Txt>
        </View>;
      })}
    </Card>}

    <Button label={t('calendar')} icon={CalendarDays} variant="secondary" onPress={() => router.push('/calendar')} />
  </Screen>;
}

const styles = StyleSheet.create({
  squareIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.ground, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
});

/** Yearly income proof (PDF) for a bank, loan or scheme form, shared to WhatsApp, Files or print. */
function IncomeProof() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const today = todayInKolkata();
  const current = financialYear(today);
  const [start, setStart] = useState(String(current));
  if (!data) return null;
  const year = yearIncome(data, Number(start));
  const money = (paise: number) => formatMoney(paise, language);
  return <Card>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Landmark size={22} color={colors.primary} />
      <Txt variant="bodyStrong" accessibilityRole="header" style={{ flex: 1 }}>{t('incomeProofTitle')}</Txt>
    </View>
    <Txt variant="small">{t('incomeProofIntro')}</Txt>
    <Choice label={t('financialYearPick')} columns={3} value={start} onChange={setStart}
      options={[current, current - 1, current - 2].map((value) => ({ value: String(value), label: `${value}–${String((value + 1) % 100).padStart(2, '0')}` }))} />
    <Txt variant="bodyStrong">{t('incomeProofSummary', { days: daysText(year.halfDays), earned: money(year.earned), received: money(year.received) })}</Txt>
    <Button variant="quick" icon={FileText} label={t('incomeProofButton')} disabled={!year.employers.length}
      onPress={() => { count('report_made'); void shareStatement(yearIncomeHtml(data, Number(start), language, data.profile, today)); }} />
  </Card>;
}

/** Monthly report (PDF), shared to WhatsApp, Files or print. */
function MonthlyReport({ months, onShare }: { months: string[]; onShare: (month: string) => void }) {
  const { language } = useLanguage();
  const [chosen, setChosen] = useState(months[0]);
  return <Card>
    <Choice label={t('reportTitle')} columns={3} value={chosen} onChange={setChosen}
      options={months.map((value) => ({ value, label: formatMonth(value, language) }))} />
    <Button variant="quick" icon={FileText} label={t('monthlyReport')} onPress={() => onShare(chosen)} />
  </Card>;
}
