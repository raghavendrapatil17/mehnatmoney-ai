import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { todayInKolkata } from '@core/demoLedger.ts';
import { formatMoney, formatMonth, locale, shiftMonth } from '@core/format.ts';
import { workCalendar } from '@core/money.ts';
import { Card, Choice, Screen, Stat, TopBar, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { openEntry } from '@/components/flash';
import { useLanguage } from '@/state/language';
import { colors, fonts } from '@/theme';

const cell = {
  full: { bg: colors.primary, fg: '#FFFFFF' },
  half: { bg: colors.marigold, fg: colors.ink },
  absent: { bg: '#E6EAE7', fg: colors.muted },
} as const;

/** A month at a glance: full, half and absent days, days still unpaid, and days money came in. */
export default function CalendarScreen() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const today = todayInKolkata();
  const latest = data?.entries.filter((entry) => entry.kind === 'work' && !entry.voided)
    .reduce((max, entry) => entry.day.slice(0, 7) > max ? entry.day.slice(0, 7) : max, '') || today.slice(0, 7);
  const [month, setMonth] = useState(latest);
  const [employerId, setEmployerId] = useState('all');
  if (!data) return <Screen><Txt>{t('loading')}</Txt></Screen>;

  const days = workCalendar(data, month, employerId === 'all' ? undefined : employerId);
  const lead = (new Date(month + '-01T00:00:00Z').getUTCDay() + 6) % 7;
  const weekdays = Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(locale(language), { weekday: 'narrow', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2026, 10, 2 + index))));
  const cells = [...Array.from({ length: lead }, () => null), ...days];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, row) => cells.slice(row * 7, row * 7 + 7));
  const employers = data.employers.filter((employer) => !employer.archived);

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('calendar')} onBack={() => router.back()} />
    <Card>
      <View style={styles.monthRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('previousMonth')} onPress={() => setMonth(shiftMonth(month, -1))} style={styles.arrow}>
          <ChevronLeft color={colors.primary} size={24} /></Pressable>
        <Txt variant="heading" accessibilityRole="header">{formatMonth(month, language)}</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel={t('nextMonth')} disabled={month >= today.slice(0, 7)}
          onPress={() => setMonth(shiftMonth(month, 1))} style={[styles.arrow, month >= today.slice(0, 7) && { opacity: 0.4 }]}>
          <ChevronRight color={colors.primary} size={24} /></Pressable>
      </View>
      <View style={styles.week}>
        {weekdays.map((name, index) => <Text key={'w' + index} style={[styles.cellBox, styles.weekday]}>{name}</Text>)}
      </View>
      {weeks.map((week, row) => <View key={'r' + row} style={styles.week}>
        {week.map((day, index) => {
          if (!day) return <View key={'blank' + index} style={styles.cellBox} />;
          const tone = day.attendance ? cell[day.attendance] : { bg: colors.ground, fg: colors.inkSoft };
          const label = [String(Number(day.day.slice(8))), day.attendance ? t(day.attendance) : day.noWork ? t('noWork') + ' · ' + t('noWork' + day.noWork[0].toUpperCase() + day.noWork.slice(1)) : t('notRecorded'),
            day.unpaid ? t('unpaidDay') : '', day.paid ? t('paidDay') : ''].filter(Boolean).join(', ');
          const future = day.day > today;
          // Tapping a day opens the entry form for that date; it is still reviewed and confirmed.
          return <Pressable key={day.day} accessibilityRole="button" accessibilityLabel={label} disabled={future} style={styles.cellBox}
            onPress={() => openEntry({ day: day.day, employerId: employerId === 'all' ? undefined : employerId })}>
            {({ pressed }) => <View style={[styles.cell, { backgroundColor: tone.bg }, day.day === today && { borderWidth: 2, borderColor: colors.brand },
              (pressed || future) && { opacity: future ? 0.4 : 0.7 }]}>
              <Text style={[styles.dayText, { color: tone.fg }]}>{Number(day.day.slice(8))}</Text>
              {day.unpaid && <View style={styles.dot} />}
              {day.paid && <Text style={[styles.rupee, { color: tone.fg }]}>₹</Text>}
              {!day.attendance && day.noWork && <Text style={styles.rupee}>{({ rain: '🌧', festival: '🎉', sick: '🤒', none: '—' })[day.noWork]}</Text>}
            </View>}
          </Pressable>;
        })}
      </View>)}
      <Txt variant="small">{t('calendarTap')}</Txt>
      <View style={styles.legend}>
        {([['full', colors.primary], ['half', colors.marigold], ['absent', '#E6EAE7']] as const).map(([key, color]) =>
          <View key={key} style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: color }]} /><Txt variant="small">{t(key)}</Txt></View>)}
        <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: colors.brand, borderRadius: 6, width: 10, height: 10 }]} />
          <Txt variant="small">{t('unpaidDay')}</Txt></View>
        <View style={styles.legendItem}><Txt variant="bodyStrong">₹</Txt><Txt variant="small">{t('paidDay')}</Txt></View>
        <View style={styles.legendItem}><Txt variant="small">🌧 🎉 🤒</Txt><Txt variant="small">{t('noWork')}</Txt></View>
      </View>
    </Card>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Stat label={t('daysWorked')} value={String(days.filter((day) => day.attendance === 'full' || day.attendance === 'half').length)} />
      <Stat label={t('earnedAmount')} value={formatMoney(days.reduce((sum, day) => sum + day.earned, 0), language)} />
      <Stat label={t('unpaidDay')} value={String(days.filter((day) => day.unpaid).length)} />
    </View>
    <Choice label={t('employer')} value={employerId} onChange={setEmployerId}
      options={[{ value: 'all', label: t('allEmployers') }, ...employers.map((employer) => ({ value: employer.id, label: employer.name }))]} />
  </Screen>;
}

const styles = StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  cellBox: { flex: 1, padding: 3 },
  weekday: { textAlign: 'center', fontFamily: fonts.bold, fontSize: 12, color: colors.muted },
  cell: { aspectRatio: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontFamily: fonts.bold, fontSize: 15 },
  dot: { position: 'absolute', top: 4, right: 4, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand, borderWidth: 1, borderColor: '#FFFFFF' },
  rupee: { position: 'absolute', bottom: 1, fontSize: 10, fontFamily: fonts.bold },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 14, height: 14, borderRadius: 4 },
});
