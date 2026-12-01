import { router } from 'expo-router';
import { Volume2 } from 'lucide-react-native';
import { rightsTopics } from '@core/advice.ts';
import { t } from '@core/i18n.ts';
import { Button, Card, Screen, TopBar, Txt } from '@/components/ui';
import { speak } from '@/lib/speech';
import { useLanguage } from '@/state/language';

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
  </Screen>;
}
