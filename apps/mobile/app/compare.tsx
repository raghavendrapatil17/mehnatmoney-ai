import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Volume2 } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { sampleMonth, todayInKolkata } from '@core/demoLedger.ts';
import { formatMoney, formatMonth, shiftMonth } from '@core/format.ts';
import { discrepancyReply } from '@core/reply.ts';
import { Button, Card, Choice, Notice, Screen, Stat, TopBar, Txt } from '@/components/ui';
import { speak } from '@/lib/speech';
import { useDiary, useDiscrepancy } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

/** R10: days recorded, expected, stated and the difference, shown apart from pending. */
export default function Compare() {
  const params = useLocalSearchParams<{ employerId?: string; month?: string; fromVoice?: string }>();
  const { data } = useDiary();
  const { language } = useLanguage();
  const employers = data?.employers.filter((employer) => !employer.archived) ?? [];
  const latestStatement = data?.entries.findLast((entry) => entry.kind === 'statement' && !entry.voided);
  const [employerId, setEmployerId] = useState(params.employerId || latestStatement?.employerId || employers[0]?.id || '');
  const [month, setMonth] = useState(params.month || latestStatement?.day.slice(0, 7)
    || (data?.entries.some((entry) => entry.sample) ? sampleMonth : todayInKolkata().slice(0, 7)));
  const summary = useDiscrepancy(employerId, month);
  const employer = employers.find((item) => item.id === employerId);
  const reply = employer && summary && !summary.loading ? discrepancyReply(language, employer.name, month, summary) : null;

  // A voice request gets its answer read aloud once.
  const spoken = useRef(false);
  useEffect(() => {
    if (params.fromVoice === '1' && reply && !spoken.current) {
      spoken.current = true;
      speak(reply, language);
    }
  }, [params.fromVoice, reply, language]);

  const money = (paise: number) => formatMoney(paise, language);
  const difference = summary?.stated == null ? 0 : summary.expected - summary.stated;
  const months = [...new Set([month, todayInKolkata().slice(0, 7), shiftMonth(todayInKolkata().slice(0, 7), -1)])];

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('compare')} onBack={() => router.back()} />
    <Choice label={t('employer')} value={employerId} onChange={setEmployerId}
      options={employers.map((item) => ({ value: item.id, label: item.name }))} />
    <Choice label={t('period')} value={month} onChange={setMonth} columns={3}
      options={months.map((value) => ({ value, label: formatMonth(value, language) }))} />
    {employer && summary && <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Stat label={t('recordedDays')} value={String(summary.days)} style={{ backgroundColor: colors.card }} />
        <Stat label={t('expected')} value={money(summary.expected)} style={{ backgroundColor: colors.card }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Stat label={t('stated')} value={summary.stated === null ? '—' : money(summary.stated)} style={{ backgroundColor: colors.card }} />
        <Stat label={t('pending')} value={money(data?.balances[employer.id]?.pending ?? 0)} style={{ backgroundColor: colors.card }} />
      </View>
      <Notice tone={summary.stated === null ? 'grey' : difference > 0 ? 'red' : 'settled'}>
        <Txt variant="heading" style={{ color: difference > 0 ? colors.dangerInk : colors.ink }}>
          {summary.loading ? t('loading') : summary.stated === null ? t('noStatement')
            : difference === 0 ? t('noDifference') : t(difference > 0 ? 'shortfall' : 'higher') + ' ' + money(Math.abs(difference))}
        </Txt>
      </Notice>
      {reply && <Card>
        <Txt>{reply}</Txt>
        <Button label={t('read')} icon={Volume2} variant="secondary" onPress={() => speak(reply, language)} />
      </Card>}
    </>}
  </Screen>;
}
