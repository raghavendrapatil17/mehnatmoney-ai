import { View } from 'react-native';
import { router } from 'expo-router';
import { Volume2 } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { schemeKeys } from '@core/strings.law.ts';
import { Button, Card, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { speak } from '@/lib/speech';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';
import { SchemeCheck } from '@/components/scheme-check';

const parts = ['what', 'who', 'bring', 'where'] as const;
const labels = { what: 'schemeWhat', who: 'schemeWho', bring: 'schemeBring', where: 'schemeWhere' } as const;

/** Short spoken guides to government schemes for workers. Fixed, checked text; nothing about the worker is sent. */
export default function Schemes() {
  const { language } = useLanguage();
  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('schemes')} onBack={() => router.back()} />
    <Txt variant="small">{t('schemesIntro')}</Txt>
    <SchemeCheck />
    {schemeKeys.map((key) => {
      const text = (part: string) => t(`scheme_${key}_${part}`);
      return <Card key={key}>
        <Txt variant="heading" accessibilityRole="header">{text('name')}</Txt>
        {parts.map((part) => <View key={part} style={{ gap: 2 }}>
          <Txt variant="label" style={{ color: colors.primary }}>{t(labels[part])}</Txt>
          <Txt>{text(part)}</Txt>
        </View>)}
        <Button variant="quick" icon={Volume2} label={t('read')}
          onPress={() => speak([text('name'), ...parts.map((part) => t(labels[part]) + ': ' + text(part))].join('. '), language)} />
      </Card>;
    })}
    <Notice tone="marigold"><Txt>{t('schemesCheck')}</Txt></Notice>
  </Screen>;
}
