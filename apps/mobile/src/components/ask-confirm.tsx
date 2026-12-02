// Item 1: ask an employer to confirm the days and amounts for chosen dates. The employer opens a link in the web app
// (no login) and answers once; the answer never changes the worker's records.
import { useState } from 'react';
import { Share, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Share2 } from 'lucide-react-native';
import { formatDay } from '@core/dates.ts';
import type { Employer } from '@core/demoLedger.ts';
import { createEmployerCheck, loadEmployerChecks } from '@core/diaryApi.ts';
import type { Language } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { DatePickButton } from '@/components/date-pick';
import { Button, Card, Chip, Notice, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';

/** Where the web app is hosted; the employer's page lives there. Without it the feature is hidden. */
const webUrl = process.env.EXPO_PUBLIC_WEB_URL?.trim().replace(/\/$/, '');

export function AskConfirm({ employer, language, today, defaultFrom }: { employer: Employer; language: Language; today: string; defaultFrom: string }) {
  const { mode } = useDiary();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(today);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const checks = useQuery({ queryKey: ['checks', employer.id], queryFn: () => loadEmployerChecks(employer.id), enabled: mode === 'connected' });
  if (mode !== 'connected' || !webUrl) return null;

  async function make() {
    setWorking(true);
    setFailed(false);
    try {
      const token = await createEmployerCheck(employer.id, from, to);
      await Share.share({ message: t('checkShareText', { employer: employer.name, from: formatDay(from, language, today),
        to: formatDay(to, language, today), link: webUrl + '/confirm/' + token }) });
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['checks', employer.id] });
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  }

  return <View style={{ gap: 10 }}>
    {open ? <Card>
      <Txt variant="heading">{t('askConfirm')}</Txt>
      <Txt variant="small">{t('askConfirmNote', { employer: employer.name })}</Txt>
      <Txt variant="bodyStrong">{t('fromDate')}: {formatDay(from, language, today)}</Txt>
      <DatePickButton value={from} today={to} onChange={setFrom} />
      <Txt variant="bodyStrong">{t('toDate')}: {formatDay(to, language, today)}</Txt>
      <DatePickButton value={to} today={today} onChange={setTo} />
      {failed && <Notice tone="red"><Txt>{t('checkFailed')}</Txt></Notice>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setOpen(false)} />
        <Button label={t('checkMake')} icon={Share2} variant="whatsapp" style={{ flex: 2 }} disabled={working || from > to} onPress={() => void make()} />
      </View>
    </Card> : <Button variant="quick" icon={BadgeCheck} label={t('askConfirm')} onPress={() => setOpen(true)} />}
    {Boolean(checks.data?.length) && <Card>
      <Txt variant="bodyStrong">{t('checksTitle')}</Txt>
      {checks.data!.slice(0, 5).map((check) => <View key={check.id} style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <Txt variant="small" style={{ flex: 1 }}>{formatDay(check.from, language, today)} – {formatDay(check.to, language, today)}</Txt>
          <Chip tone={check.answer === 'correct' ? 'settled' : check.answer === 'not_correct' ? 'red' : 'grey'}
            label={t(check.answer === 'correct' ? 'checkCorrect' : check.answer === 'not_correct' ? 'checkNotCorrect' : 'checkWaiting')} />
        </View>
        {check.note && <Txt>“{check.note}”</Txt>}
      </View>)}
    </Card>}
  </View>;
}
