// Item 4: "Did you work today?" One tap per employer (like their last day), then the usual Confirm screen.
import { useEffect, useState } from 'react';
import { count } from '@/lib/usage';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Check, Mic, Moon } from 'lucide-react-native';
import type { DiaryData } from '@core/demoLedger.ts';
import { checkinChoices, checkinDrafts } from '@core/draft.ts';
import { noWorkReasons } from '@core/demoLedger.ts';
import { useDiary } from '@/state/diary';
import { formatMoney, type Language } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { Button, Card, Txt } from '@/components/ui';
import { newId } from '@/lib/supabase';
import { colors } from '@/theme';

const key = (today: string) => 'checkin-done-' + today;
const hourInIndia = () => Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(new Date()));

/** Whether to show the check-in: from 5 pm (or when opened from the reminder), nothing recorded today, not answered today. */
export function useCheckinDue(data: DiaryData | undefined, today: string, forced: boolean) {
  const [answered, setAnswered] = useState<boolean | null>(null);
  useEffect(() => {
    void AsyncStorage.getItem(key(today)).then((value) => setAnswered(value === '1')).catch(() => setAnswered(false));
  }, [today]);
  const recorded = Boolean(data?.entries.some((entry) => entry.kind === 'work' && !entry.voided && entry.day === today)
    || data?.noWork?.some((item) => item.day === today));
  const due = answered === false && !recorded && (forced || hourInIndia() >= 17);
  return { due, hide: () => { setAnswered(true); void AsyncStorage.setItem(key(today), '1'); } };
}

export function CheckinCard({ data, today, language, onNone }: { data: DiaryData; today: string; language: Language; onNone: () => void }) {
  const { markNoWork, busy } = useDiary();
  const [asking, setAsking] = useState(false);
  const choices = checkinChoices(data.entries, data.employers, today);
  const [picked, setPicked] = useState(() => new Set(choices.map((entry) => entry.id)));
  const name = (id: string) => data.employers.find((employer) => employer.id === id)?.name ?? '';
  return <Card style={{ borderColor: colors.marigold, borderWidth: 2 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Moon color={colors.onMarigoldSoft} size={22} />
      <Txt variant="heading" accessibilityRole="header">{t('checkinTitle')}</Txt>
    </View>
    <Txt variant="small">{t('checkinNote')}</Txt>
    {choices.map((entry) => {
      const on = picked.has(entry.id);
      return <Pressable key={entry.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setPicked((current) => {
        const next = new Set(current);
        if (on) next.delete(entry.id); else next.add(entry.id);
        return next;
      })} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2,
        borderColor: on ? colors.primary : colors.lineStrong, backgroundColor: on ? colors.primarySoft : colors.card }}>
        <View style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: on ? colors.primary : colors.lineStrong,
          backgroundColor: on ? colors.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {on && <Check color="#FFFFFF" size={16} strokeWidth={3} />}</View>
        <Txt variant="bodyStrong" style={{ flex: 1 }}>{name(entry.employerId)}</Txt>
        <Txt variant="small">{t(entry.work!.attendance)} · {formatMoney(entry.work!.rate, language)}</Txt>
      </Pressable>;
    })}
    {choices.length > 0 && <Button label={t('review')} disabled={!picked.size} onPress={() => {
      const drafts = checkinDrafts(choices.filter((entry) => picked.has(entry.id)), data.entries, data.employers, today, newId);
      if (drafts.length) count('checkin_used');
      if (drafts.length) router.push({ pathname: '/batch', params: { drafts: JSON.stringify(drafts) } });
    }} />}
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button stacked variant="mic" icon={Mic} label={t('speakEntry')} style={{ flex: 1 }} onPress={() => router.push('/voice')} />
      <Button stacked variant="secondary" label={t('checkinNone')} style={{ flex: 1 }} onPress={() => setAsking(true)} />
    </View>
    {asking && <View style={{ gap: 8 }}>
      <Txt variant="bodyStrong">{t('noWorkReason')}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {noWorkReasons.map((reason) => <Button key={reason} variant="secondary" disabled={busy} style={{ flexBasis: '47%', flexGrow: 1 }}
          label={t('noWork' + reason[0].toUpperCase() + reason.slice(1))}
          onPress={() => void markNoWork(today, reason).then((saved) => { if (saved) onNone(); })} />)}
      </View>
    </View>}
  </Card>;
}
