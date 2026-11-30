import { Share, View } from 'react-native';
import { router } from 'expo-router';
import { Download, EyeOff, Scale, ShieldCheck, UserRound } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { exportCsv } from '@core/privacy.ts';
import { Button, Card, Screen, TopBar, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

const sections = [
  { icon: UserRound, title: 'privacyStoreTitle', text: 'privacyStore' },
  { icon: ShieldCheck, title: 'privacyWhoTitle', text: 'privacyWho' },
  { icon: EyeOff, title: 'privacyNeverTitle', text: 'privacyNever' },
  { icon: Scale, title: 'privacyRightsTitle', text: 'privacyRights' },
] as const;

/** What the diary keeps, who can see it, and the worker's rights; with a download of all their data. */
export default function Privacy() {
  const { data } = useDiary();
  const { language } = useLanguage();
  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('privacyTitle')} onBack={() => router.back()} />
    <Txt variant="small">{t('privacyIntro')}</Txt>
    {sections.map(({ icon: Icon, title, text }) => <Card key={title} style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon color={colors.primary} size={20} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="heading">{t(title)}</Txt>
        <Txt>{t(text)}</Txt>
      </View>
    </Card>)}
    <Button label={t('downloadData')} icon={Download}
      onPress={() => data && void Share.share({ title: 'mehnatmoney-diary.csv', message: exportCsv(data, language) }).catch(() => undefined)} />
  </Screen>;
}
