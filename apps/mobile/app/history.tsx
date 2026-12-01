import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Search } from 'lucide-react-native';
import { todayInKolkata, type EntryKind } from '@core/demoLedger.ts';
import { formatDay } from '@core/dates.ts';
import { formatMoney } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { filterHistory, type HistoryFilter } from '@core/money.ts';
import { DatePickButton } from '@/components/date-pick';
import { Button, Card, Chip, Choice, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

const kinds: EntryKind[] = ['work', 'payment', 'advance', 'deduction', 'statement', 'expense'];

/** Searchable history: by employer, type, dates and name or amount. Read only; cancelling stays on the employer page. */
export default function History() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const [filter, setFilter] = useState<HistoryFilter>({});
  const [more, setMore] = useState(false);
  if (!data) return <Screen><Txt>{t('loading')}</Txt></Screen>;
  const today = todayInKolkata();
  const set = (change: Partial<HistoryFilter>) => setFilter((current) => ({ ...current, ...change }));
  const result = filterHistory(data, filter);
  const name = (id: string) => data.employers.find((employer) => employer.id === id)?.name;
  const shown = result.entries.slice(0, 150);

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('historyTitle')} onBack={() => router.back()} />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingHorizontal: 14, borderRadius: 14,
      borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card }}>
      <Search color={colors.muted} size={20} />
      <TextInput accessibilityLabel={t('historySearch')} placeholder={t('historySearch')} placeholderTextColor={colors.muted}
        value={filter.text ?? ''} onChangeText={(text) => set({ text })} style={{ flex: 1, fontSize: 18, color: colors.ink }} />
    </View>
    <Choice label={t('employer')} value={filter.employerId ?? 'all'} onChange={(value) => set({ employerId: value === 'all' ? undefined : value })}
      options={[{ value: 'all', label: t('allEmployers') }, ...data.employers.map((employer) => ({ value: employer.id, label: employer.name }))]} />
    <Choice label={t('type')} columns={3} value={filter.kind || 'all'} onChange={(value) => set({ kind: value === 'all' ? '' : value as EntryKind })}
      options={[{ value: 'all', label: t('allTypes') }, ...kinds.map((kind) => ({ value: kind, label: t(kind) }))]} />
    {more ? <Card>
      <Txt variant="bodyStrong">{t('fromDate')}: {filter.from ? formatDay(filter.from, language, today) : '—'}</Txt>
      <DatePickButton value={filter.from ?? today} today={today} onChange={(from) => set({ from })} />
      <Txt variant="bodyStrong">{t('toDate')}: {filter.to ? formatDay(filter.to, language, today) : '—'}</Txt>
      <DatePickButton value={filter.to ?? today} today={today} onChange={(to) => set({ to })} />
      <Choice label={t('showCancelled')} value={filter.showCancelled ? 'yes' : 'no'} onChange={(value) => set({ showCancelled: value === 'yes' })}
        options={[{ value: 'no', label: t('no') }, { value: 'yes', label: t('yes') }]} />
    </Card> : <Button variant="ghost" label={t('fromDate') + ' / ' + t('toDate')} onPress={() => setMore(true)} />}
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Txt variant="bodyStrong" style={{ color: colors.muted, flex: 1 }}>
        {t('historyCount', { count: result.entries.length, amount: formatMoney(result.total, language) })}</Txt>
      {Object.values(filter).some(Boolean) && <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setFilter({})}>
        <Txt variant="bodyStrong" style={{ color: colors.primary }}>{t('clearFilters')}</Txt></Pressable>}
    </View>
    {!shown.length ? <Notice tone="grey"><Txt>{t('historyEmpty')}</Txt></Notice>
      : <Card>
        {shown.map((entry, index) => <View key={entry.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56,
          borderTopWidth: index ? 1 : 0, borderTopColor: colors.line, opacity: entry.voided ? 0.55 : 1 }}>
          <View style={{ flex: 1 }}>
            <Txt variant="bodyStrong" numberOfLines={1}>{name(entry.employerId) ?? t('cat_' + (entry.category ?? 'other'))}</Txt>
            <Txt variant="small">{formatDay(entry.day, language, today)}</Txt>
          </View>
          <Chip tone={entry.voided ? 'grey' : entry.kind === 'work' ? 'green' : entry.kind === 'expense' || entry.kind === 'deduction' ? 'red' : 'marigold'}
            label={entry.voided ? t('cancelled') : t(entry.kind)} />
          <Txt variant="bodyStrong" style={entry.voided ? { textDecorationLine: 'line-through' } : undefined}>{formatMoney(entry.amount, language)}</Txt>
        </View>)}
      </Card>}
  </Screen>;
}
