// "Why is ₹300 pending?": the work, payments, advances and cuts behind one employer's balance.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { HelpCircle } from 'lucide-react-native';
import type { DiaryData } from '@core/demoLedger.ts';
import { formatMoney, type Language } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { balanceBreakdown } from '@core/money.ts';
import { Card, Txt } from '@/components/ui';
import { colors } from '@/theme';

export function Breakdown({ data, employerId, language }: { data: DiaryData; employerId: string; language: Language }) {
  const [open, setOpen] = useState(false);
  const parts = balanceBreakdown(data, employerId);
  if (!parts.balance && !parts.earned) return null;
  const money = (paise: number) => formatMoney(paise, language);
  const question = parts.advanceHeld
    ? t('whyAdvance', { amount: money(parts.advanceHeld) }) : t('whyPending', { amount: money(parts.pending) });
  const rows: [string, number, boolean][] = [
    ...(parts.opening ? [[t('bdOpening'), parts.opening, false] as [string, number, boolean]] : []),
    [t('bdEarned', { count: parts.workDays }), parts.earned, false],
    [t('bdPaid', { count: parts.payments }), parts.paid, true],
    ...(parts.advances ? [[t('bdAdvance', { count: parts.advanceCount }), parts.advances, true] as [string, number, boolean]] : []),
    ...(parts.deducted ? [[t('bdDeducted', { count: parts.deductions }), parts.deducted, true] as [string, number, boolean]] : []),
  ];
  return <View style={{ gap: 8 }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
      style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: 14,
        borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card }}>
      <HelpCircle color={colors.primary} size={22} />
      <Txt variant="bodyStrong" style={{ flex: 1, color: colors.primary }}>{question}</Txt>
    </Pressable>
    {open && <Card>
      {rows.map(([label, value, minus]) => <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10,
        paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
        <Txt style={{ flex: 1, color: colors.inkSoft }}>{label}</Txt>
        <Txt variant="bodyStrong" style={minus ? { color: colors.danger } : undefined}>{minus ? '− ' : '+ '}{money(value)}</Txt>
      </View>)}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
        <Txt variant="bodyStrong" style={{ color: colors.primary }}>{t(parts.advanceHeld ? 'bdHeld' : 'bdPending')}</Txt>
        <Txt variant="amountM" style={{ color: colors.primary }}>= {money(parts.advanceHeld || parts.pending)}</Txt>
      </View>
    </Card>}
  </View>;
}
