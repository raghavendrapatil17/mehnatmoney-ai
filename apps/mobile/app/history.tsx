import { useState } from 'react';
import { Image, Modal, Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Camera, Search, Trash2, X } from 'lucide-react-native';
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
import { addPhoto, photoFor, removePhoto } from '@/lib/work-photos';

const kinds: EntryKind[] = ['work', 'payment', 'advance', 'deduction', 'statement', 'expense', 'income', 'borrow', 'repay'];

/** Searchable history: by employer, type, dates and name or amount. Read only; cancelling stays on the employer page. */
export default function History() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const [filter, setFilter] = useState<HistoryFilter>({});
  const [more, setMore] = useState(false);
  // Work photos live only on this phone; `photos` re-reads them after one is added or removed.
  const [photos, setPhotos] = useState(0);
  const [viewing, setViewing] = useState<{ employerId: string; day: string } | null>(null);
  const [cameraOff, setCameraOff] = useState(false);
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
            <Txt variant="bodyStrong" numberOfLines={1}>{entry.party ?? name(entry.employerId) ?? t('cat_' + (entry.category ?? 'other'))}</Txt>
            <Txt variant="small">{formatDay(entry.day, language, today)}</Txt>
          </View>
          <Chip tone={entry.voided ? 'grey' : entry.kind === 'work' ? 'green' : entry.kind === 'expense' || entry.kind === 'deduction' || entry.kind === 'repay' ? 'red' : 'marigold'}
            label={entry.voided ? t('cancelled') : t(entry.goods ? 'borrowGoods' : entry.kind)} />
          <Txt variant="bodyStrong" style={entry.voided ? { textDecorationLine: 'line-through' } : undefined}>{formatMoney(entry.amount, language)}</Txt>
          {entry.kind === 'work' && !entry.voided && !entry.sample && <PhotoButton key={photos} employerId={entry.employerId} day={entry.day}
            label={t('photoView', { date: formatDay(entry.day, language, today) })}
            onView={() => setViewing({ employerId: entry.employerId, day: entry.day })}
            onAdd={() => void addPhoto(entry.employerId, entry.day, true).then((added) => { setCameraOff(false); if (added) setPhotos((n) => n + 1); })
              .catch(() => setCameraOff(true))} />}
        </View>)}
      </Card>}
    {cameraOff && <Notice tone="red"><Txt>{t('cameraSettings')}</Txt></Notice>}
    <Txt variant="small">{t('photoHint')}</Txt>
    <Modal visible={Boolean(viewing)} animationType="fade" onRequestClose={() => setViewing(null)}>
      {viewing && <View style={{ flex: 1, backgroundColor: '#000', padding: 16, gap: 12, justifyContent: 'center' }}>
        <Txt variant="bodyStrong" style={{ color: '#fff' }}>
          {(name(viewing.employerId) ?? '') + ' · ' + t('photoView', { date: formatDay(viewing.day, language, today) })}</Txt>
        <Image key={photos} source={{ uri: photoFor(viewing.employerId, viewing.day)?.uri }} resizeMode="contain" style={{ flex: 1 }}
          accessibilityLabel={t('photoView', { date: formatDay(viewing.day, language, today) })} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label={t('photoRemove')} icon={Trash2} variant="danger" style={{ flex: 1 }}
            onPress={() => { removePhoto(viewing.employerId, viewing.day); setPhotos((n) => n + 1); setViewing(null); }} />
          <Button label={t('close')} icon={X} variant="secondary" style={{ flex: 1 }} onPress={() => setViewing(null)} />
        </View>
      </View>}
    </Modal>
  </Screen>;
}

/** A small photo of the work day, or a camera button to add one. */
function PhotoButton({ employerId, day, label, onView, onAdd }: { employerId: string; day: string; label: string; onView: () => void; onAdd: () => void }) {
  const photo = photoFor(employerId, day);
  return <Pressable accessibilityRole="button" accessibilityLabel={photo ? label : t('photoAdd')} hitSlop={6} onPress={photo ? onView : onAdd}
    style={{ width: 48, height: 48, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }}>
    {photo ? <Image source={{ uri: photo.uri }} style={{ width: 48, height: 48 }} /> : <Camera color={colors.primary} size={22} />}
  </Pressable>;
}
