import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Phone, Volume2 } from 'lucide-react-native';
import { helplines, rightsTopics } from '@core/advice.ts';
import { t } from '@core/i18n.ts';
import { Button, Card, Screen, TopBar, Txt } from '@/components/ui';
import { speak } from '@/lib/speech';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

/** Item 10: answers about wage rights, only from fixed, checked text (rule 9). Also reachable by voice. */
export default function Rights() {
  const { language } = useLanguage();
  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('rightsTitle')} onBack={() => router.back()} />
    <Txt variant="small">{t('rightsNote')}</Txt>
    {rightsTopics.map((topic) => <Card key={topic}>
      <Txt variant="heading" accessibilityRole="header">{t(`rights_${topic}_q`)}</Txt>
      <Txt>{t(`rights_${topic}_a`)}</Txt>
      <Button variant="quick" icon={Volume2} label={t('read')}
        onPress={() => speak(t(`rights_${topic}_q`) + ' ' + t(`rights_${topic}_a`), language)} />
    </Card>)}
    <Card>
      <Txt variant="heading" accessibilityRole="header">{t('helplinesTitle')}</Txt>
      <Txt variant="small">{t('helplinesNote')}</Txt>
      {helplines.map((line, index) => <Pressable key={line.id} accessibilityRole="button"
        accessibilityLabel={t('help_' + line.id) + ', ' + t('callNumber', { number: line.number })}
        onPress={() => void Linking.openURL('tel:' + line.number)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderTopWidth: index ? 1 : 0, borderTopColor: colors.line }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Phone color={colors.primary} size={20} /></View>
        <Txt variant="bodyStrong" style={{ flex: 1 }}>{t('help_' + line.id)}</Txt>
        <Txt variant="bodyStrong" style={{ color: colors.primary, fontSize: 18 }}>{line.number}</Txt>
      </Pressable>)}
    </Card>
  </Screen>;
}
