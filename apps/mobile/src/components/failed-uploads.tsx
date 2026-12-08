// Offline recovery: uploads the server refused stay visible on Home with Retry, Edit or Discard. Nothing is lost
// silently, and nothing here counts in a balance until it is saved.
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { CloudOff, Pencil, RotateCw, Trash2 } from 'lucide-react-native';
import type { Employer } from '@core/demoLedger.ts';
import { formatDay } from '@core/dates.ts';
import { formatMoney, paiseToInput, type Language } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { outboxKey, type OutboxItem } from '@core/insights.ts';
import { Button, Card, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { colors } from '@/theme';

function describe(item: OutboxItem, employers: Employer[], language: Language, today: string) {
  const name = (id: string) => employers.find((employer) => employer.id === id)?.name ?? '';
  if (item.type === 'employer') return t('failedEmployer', { name: item.employer.name });
  if (item.type === 'void') return t('failedVoid');
  if (item.type === 'batch') return t('failedBatch', { count: item.drafts.length });
  const draft = item.draft;
  return [draft.employerId ? name(draft.employerId) : t('cat_' + (draft.category ?? 'other')), t(draft.kind),
    formatMoney(draft.amount + (draft.paymentAmount ?? 0), language), formatDay(draft.day, language, today)].filter(Boolean).join(' · ');
}

export function FailedUploads({ employers, language, today }: { employers: Employer[]; language: Language; today: string }) {
  const { failed, retryFailed, discardFailed } = useDiary();
  const [discarding, setDiscarding] = useState<string | null>(null);
  if (!failed.length) return null;

  function edit(item: OutboxItem) {
    if (item.type !== 'entry') return;
    const draft = item.draft;
    const replaces = outboxKey(item);
    if (draft.kind === 'borrow' || draft.kind === 'repay') {
      router.push({ pathname: '/loans', params: { replaces,
        prefill: JSON.stringify({ party: draft.party ?? '', amount: paiseToInput(draft.amount), day: draft.day, repay: draft.kind === 'repay', goods: draft.goods }) } });
      return;
    }
    if (draft.kind === 'expense') {
      router.push({ pathname: '/spend', params: { replaces,
        prefill: JSON.stringify({ amount: paiseToInput(draft.amount), category: draft.category ?? '', day: draft.day }) } });
      return;
    }
    const kind = draft.kind === 'work' && draft.paymentAmount !== undefined ? 'workAndPayment' : draft.kind;
    const amount = draft.kind === 'work' ? paiseToInput(draft.work?.rate ?? draft.amount) : paiseToInput(draft.amount);
    router.push({ pathname: '/entry', params: { replaces, prefill: JSON.stringify({
      kind, employerId: draft.employerId, attendance: draft.work?.attendance, amount, day: draft.day,
      overtime: draft.work?.overtime ? paiseToInput(draft.work.overtime) : undefined,
      payment: draft.paymentAmount !== undefined ? paiseToInput(draft.paymentAmount) : undefined,
    }) } });
  }

  return <Card style={{ borderColor: colors.danger, borderWidth: 2 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <CloudOff color={colors.danger} size={22} />
      <Txt variant="heading" accessibilityRole="header" style={{ flex: 1, color: colors.dangerInk }}>{t('failedTitle', { count: failed.length })}</Txt>
    </View>
    <Txt variant="small">{t('failedNote')}</Txt>
    {failed.map((item) => {
      const key = outboxKey(item);
      return <View key={key} style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 }}>
        <Txt variant="bodyStrong">{describe(item, employers, language, today)}</Txt>
        {discarding === key
          ? <View style={{ gap: 8 }}>
            <Txt>{t('discardConfirm')}</Txt>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setDiscarding(null)} />
              <Button label={t('discard')} variant="danger" icon={Trash2} style={{ flex: 1 }}
                onPress={() => { setDiscarding(null); void discardFailed(key); }} />
            </View>
          </View>
          : <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button stacked variant="quick" icon={RotateCw} label={t('retry')} style={{ flex: 1 }} onPress={() => void retryFailed(key)} />
            {item.type === 'entry' && <Button stacked variant="quick" icon={Pencil} label={t('edit')} style={{ flex: 1 }} onPress={() => edit(item)} />}
            <Button stacked variant="secondary" icon={Trash2} label={t('discard')} style={{ flex: 1 }} onPress={() => setDiscarding(key)} />
          </View>}
      </View>;
    })}
  </Card>;
}
