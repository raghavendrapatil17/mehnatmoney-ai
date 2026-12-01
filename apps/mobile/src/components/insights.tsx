// "For you": what the worker's own records show (items 6-9), as fixed sentences. Hidden when there is nothing to say.
import { Pressable, View } from 'react-native';
import { Lightbulb, Volume2 } from 'lucide-react-native';
import { insights } from '@core/advice.ts';
import type { DiaryData } from '@core/demoLedger.ts';
import type { Language } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { Card, Txt } from '@/components/ui';
import { speak } from '@/lib/speech';
import { colors } from '@/theme';

const tones = { red: colors.danger, marigold: colors.marigold, green: colors.settled };

export function InsightsCard({ data, today, language }: { data: DiaryData; today: string; language: Language }) {
  const lines = insights(data, today, language);
  if (!lines.length) return null;
  return <Card>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Lightbulb color={colors.primary} size={20} />
      <Txt variant="heading" style={{ flex: 1 }} accessibilityRole="header">{t('insightsTitle')}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={t('read')} hitSlop={8} style={{ padding: 10 }}
        onPress={() => speak(lines.map((line) => line.text).join(' '), language)}><Volume2 color={colors.primary} size={22} /></Pressable>
    </View>
    {lines.map((line) => <View key={line.key} style={{
      borderLeftWidth: 4, borderLeftColor: tones[line.tone], backgroundColor: colors.ground, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8,
    }}><Txt>{line.text}</Txt></View>)}
  </Card>;
}
