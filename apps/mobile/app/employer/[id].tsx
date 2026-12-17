import { useState } from 'react';
import { FileText, Gavel } from 'lucide-react-native';
import { advancePlan, lateSummary, upcomingPayDays, wagePeriods, type WagePeriod } from '@core/wages.ts';
import { parsePaise } from '@core/demoLedger.ts';
import { paiseToInput } from '@core/format.ts';
import { Choice, Field } from '@/components/ui';
import { payPatternLines, statementHtml } from '@core/insights.ts';
import { shareStatement } from '@/lib/statement';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Banknote, BriefcaseBusiness, Clock, Scale } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { daysBetween, oldestUnpaid, todayInKolkata, type Entry } from '@core/demoLedger.ts';
import { formatDay, waitingFor } from '@core/dates.ts';
import { formatMoney, formatMonth } from '@core/format.ts';
import { openEntry } from '@/components/flash';
import { Avatar, Button, Card, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, fonts, radius } from '@/theme';
import { LetterCard } from '@/components/letter';
import { Breakdown } from '@/components/breakdown';
import { MinWageNote } from '@/components/min-wage';
import { EmployerPhone, EmployerRate } from '@/components/employer-phone';
import { AskConfirm } from '@/components/ask-confirm';

/** PRD screen 5 (detail): balance, overdue note, unpaid days, history and cancelling an entry (R9). */
export default function EmployerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, busy, undo, setFlash, saveTerms } = useDiary();
  const { language } = useLanguage();
  const [tab, setTab] = useState<EmployerTab>('unpaid');
  const [statementFailed, setStatementFailed] = useState(false);
  const current = data?.employers.find((item) => item.id === id);
  const [period, setPeriod] = useState<WagePeriod>(current?.period ?? 'day');
  const [cut, setCut] = useState(current?.advanceCut ? paiseToInput(current.advanceCut) : '');
  const [termsError, setTermsError] = useState(false);
  const [cancelling, setCancelling] = useState<Entry | null>(null);
  if (!data) return <Screen><Txt>{t('loading')}</Txt></Screen>;
  const employer = data.employers.find((item) => item.id === id);
  if (!employer) return <Screen><TopBar onBack={() => router.back()} /><Txt>{t('employerNotFound')}</Txt></Screen>;

  const today = todayInKolkata();
  const money = (paise: number) => formatMoney(paise, language);
  const balance = data.balances[employer.id] ?? { pending: 0, advance: 0 };
  const unpaid = data.dues.filter((due) => due.employerId === employer.id && due.due > 0);
  const oldest = oldestUnpaid(data.dues, employer.id);
  const late = oldest ? daysBetween(oldest.day, today) > 7 : false;
  const history = data.entries.filter((entry) => entry.employerId === employer.id).slice().reverse();
  const lawLate = lateSummary(data, employer, today);
  const plan = advancePlan(balance.advance, employer.advanceCut);
  const latestStatement = data.entries.findLast((entry) => entry.kind === 'statement' && !entry.voided && entry.employerId === employer.id);

  async function confirmCancel() {
    if (cancelling && await undo(cancelling)) {
      setCancelling(null);
      setFlash({ notice: 'undone' });
    }
  }

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar onBack={() => router.back()} />
    {statementFailed && <Notice tone="red"><Txt>{t('statementFailed')}</Txt></Notice>}
    {lawLate.amount > 0 && <Notice tone="red" icon={Gavel}>
      <Txt variant="bodyStrong" style={{ color: colors.dangerInk }}>{t('lawLate', { amount: money(lawLate.amount), days: lawLate.days })}</Txt>
      <Txt variant="small">{t('lawNote')}</Txt>
    </Notice>}
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={employer.name} size={56} />
        <View style={{ flex: 1 }}>
          <Txt variant="title" accessibilityRole="header">{employer.name}</Txt>
          <Txt variant="small">{employer.rate ? t('perDay', { amount: money(employer.rate) }) : t('noRate')}</Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <Txt variant="label" style={{ fontSize: 15 }}>{t('pending')}</Txt>
          <Txt variant="amount" style={{ fontSize: 40, lineHeight: 46 }}>{money(balance.pending)}</Txt>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Txt variant="label">{t('advanceHeld')}</Txt>
          <Txt variant="amountM">{money(balance.advance)}</Txt>
        </View>
      </View>
      {oldest && <Notice tone={late ? 'red' : 'grey'} icon={Clock}>
        <Txt variant="bodyStrong" style={{ color: late ? colors.dangerInk : colors.ink }}>
          {t('oldestUnpaid', { day: formatDay(oldest.day, language, today), ago: waitingFor(oldest.day, today) })}
        </Txt>
        <Txt variant="small">{t('overdueNote')}</Txt>
      </Notice>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button stacked variant="quick" icon={BriefcaseBusiness} label={t('workedToday')} style={{ flex: 1 }}
          onPress={() => openEntry({ kind: 'work', employerId: employer.id })} />
        <Button stacked variant="quick" icon={Banknote} label={t('gotPaid')} style={{ flex: 1 }}
          onPress={() => openEntry({ kind: 'payment', employerId: employer.id })} />
        <Button stacked variant="quick" icon={Scale} label={t('compareShort')} style={{ flex: 1 }}
          onPress={() => router.push({ pathname: '/compare', params: { employerId: employer.id, month: latestStatement?.day.slice(0, 7) ?? '' } })} />
        <Button stacked variant="quick" icon={FileText} label={t('downloadStatement')} style={{ flex: 1 }}
          onPress={() => void shareStatement(statementHtml(data, employer.id, language, data.profile, today)).then((ok) => {
            if (!ok) setStatementFailed(true);
          })} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button variant="secondary" icon={Gavel} label={t('complaintPack')} style={{ flex: 1 }}
          onPress={() => void shareStatement(statementHtml(data, employer.id, language, data.profile, today, undefined, true)).then((ok) => {
            if (!ok) setStatementFailed(true);
          })} />
      </View>
    </Card>
    {(() => {
      const payday = upcomingPayDays(data, today).find((item) => item.employer.id === employer.id);
      return payday ? <Notice tone="green"><Txt variant="bodyStrong">{t('paydayNext', {
        date: formatDay(payday.dueBy, language, today), amount: formatMoney(payday.amount, language) })}</Txt></Notice> : null;
    })()}
    <MinWageNote rate={employer.rate} minimum={data.profile.minWage} language={language} />
    {/* The long page is split like the website: unpaid days first (what the worker is owed), then history,
        then phone and terms. The balance, legal warning and buttons stay above. */}
    <View accessibilityRole="tablist" style={styles.segment}>
      {employerTabs.map((item) => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: tab === item }}
        onPress={() => setTab(item)} style={[styles.segmentItem, tab === item && styles.segmentActive]}>
        <Txt variant="bodyStrong" style={{ textAlign: 'center', color: tab === item ? colors.ink : colors.muted, fontFamily: tab === item ? fonts.bold : fonts.semibold }}>
          {item === 'unpaid' ? t('unpaidTab', { count: unpaid.length }) : t(item === 'history' ? 'tabHistory' : 'tabMore')}
        </Txt>
      </Pressable>)}
    </View>
    {tab === 'unpaid' && <>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {unpaid.length === 0 && <Txt style={{ paddingVertical: 12 }}>{t('noUnpaidDays')}</Txt>}
        {unpaid.map((due, index) => <View key={due.workLogId} style={[styles.row, index < unpaid.length - 1 && styles.rowLine]}>
          <View><Txt variant="bodyStrong">{formatDay(due.day, language, today)}</Txt>
            {due.due !== due.earned && <Txt variant="small">{t('unpaid')} {money(due.due)} / {money(due.earned)}</Txt>}</View>
          <Txt variant="amountM" style={{ fontSize: 19 }}>{money(due.due)}</Txt>
        </View>)}
      </Card>
      <Breakdown data={data} employerId={employer.id} language={language} />
      <AskConfirm employer={employer} language={language} today={today}
        defaultFrom={oldestUnpaid(data.dues, employer.id)?.day ?? today.slice(0, 8) + '01'} />
      {balance.pending > 0 && <LetterCard data={data} employer={employer} language={language} today={today} />}
      {plan && <Notice tone="marigold">
        <Txt variant="bodyStrong">{t('advancePlanText', { left: money(plan.left), days: plan.days, cut: money(plan.cut) })}</Txt>
      </Notice>}
    </>}
    {tab === 'history' && <>
      {cancelling && <Card>
        <Txt variant="heading">{t('confirmVoid')}</Txt>
        <Txt>{t(cancelling.kind)} · {money(cancelling.amount)} · {formatDay(cancelling.day, language, today)}</Txt>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setCancelling(null)} />
          <Button label={t('voidEntry')} variant="danger" style={{ flex: 2 }} disabled={busy} onPress={() => void confirmCancel()} />
        </View>
      </Card>}
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {history.length === 0 && <Txt style={{ paddingVertical: 12 }}>{t('noEntries')}</Txt>}
        {history.map((entry, index) => {
          const canCancel = !entry.voided && !entry.sample && Boolean(entry.commandId);
          return <View key={entry.id} style={[styles.row, index < history.length - 1 && styles.rowLine]}>
            <View style={{ flex: 1 }}>
              <Txt variant="bodyStrong" style={entry.voided && { textDecorationLine: 'line-through', color: colors.muted }}>{t(entry.kind)}</Txt>
              <Txt variant="small">
                {entry.kind === 'statement' ? formatMonth(entry.day.slice(0, 7), language) : formatDay(entry.day, language, today)}
                {entry.sample ? ' · ' + t('sample') : ''}{entry.voided ? ' · ' + t('cancelled') : ''}{entry.pending ? ' · ' + t('pendingUpload') : ''}
              </Txt>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Txt variant="amountM" style={{ fontSize: 19 }}>{money(entry.amount)}</Txt>
              {canCancel && <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setCancelling(entry)}>
                <Txt variant="label" style={{ color: colors.danger }}>{t('voidEntry')}</Txt>
              </Pressable>}
            </View>
          </View>;
        })}
      </Card>
    </>}
    {tab === 'more' && <>
      <EmployerPhone employer={employer} />
      <EmployerRate employer={employer} language={language} />
      {(() => {
        const lines = payPatternLines(data, employer);
        return lines.length ? <Notice tone="grey" icon={Clock}>
          <Txt variant="bodyStrong" accessibilityRole="header">{t('payPatternTitle', { name: employer.name })}</Txt>
          {lines.map((line) => <Txt key={line}>{line}</Txt>)}
          <Txt variant="small">{t('payPatternNote')}</Txt>
        </Notice> : null;
      })()}
      <Card>
        <Txt variant="heading">{t('payTerms')}</Txt>
        <Choice label={t('wagePeriod')} value={period} columns={3} onChange={setPeriod}
          options={wagePeriods.map((value) => ({ value, label: t('period_' + value) }))} />
        <Field label={t('advanceCut')} value={cut} onChangeText={setCut} keyboardType="decimal-pad" placeholder={t('optional')} />
        {termsError && <Notice tone="red"><Txt>{t('invalid')}</Txt></Notice>}
        <Button label={t('saveTerms')} variant="secondary" disabled={busy} onPress={() => {
          const paise = cut.trim() ? parsePaise(cut) : 0;
          if (paise === null) return setTermsError(true);
          setTermsError(false);
          void saveTerms(employer.id, period, paise || undefined).then((saved) => { if (saved) setFlash({ notice: 'termsSaved' }); });
        }} />
      </Card>
    </>}

  </Screen>;
}

const employerTabs = ['unpaid', 'history', 'more'] as const;
type EmployerTab = typeof employerTabs[number];

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', padding: 4, borderRadius: radius.control, backgroundColor: '#E6ECE8' },
  segmentItem: { flex: 1, minHeight: 48, paddingHorizontal: 4, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: colors.card },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 58, gap: 12 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: '#EEF2EF' },
});
