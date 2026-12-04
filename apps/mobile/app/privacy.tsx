import { Share, View } from 'react-native';
import { router } from 'expo-router';
import { BarChart3, Clock, Download, EyeOff, Mail, Scale, Server, ShieldCheck, Target, TriangleAlert, Undo2, UserRound, Volume2 } from 'lucide-react-native';
import { speak } from '@/lib/speech';
import { t } from '@core/i18n.ts';
import { exportCsv, GRIEVANCE_CONTACT, privacySections } from '@core/privacy.ts';
import { Button, Card, Screen, TopBar, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

const icons = { user: UserRound, target: Target, shield: ShieldCheck, server: Server, clock: Clock, eyeoff: EyeOff, scale: Scale,
  undo: Undo2, mail: Mail, alert: TriangleAlert, chart: BarChart3 };

/** What the diary keeps, who can see it, and the worker's rights; with a download of all their data. */
export default function Privacy() {
  const { data } = useDiary();
  const { language } = useLanguage();
  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('privacyTitle')} onBack={() => router.back()} />
    <Button label={t('read')} icon={Volume2} variant="quick" onPress={() => speak([t('privacyTitle'), t('privacyIntro'),
      ...privacySections.map(({ title, text }) => t(title) + '. ' + t(text, { contact: GRIEVANCE_CONTACT }))].join('. '), language)} />
    <Txt variant="small">{t('privacyIntro')}</Txt>
    {privacySections.map(({ icon, title, text }) => { const Icon = icons[icon]; return <Card key={title} style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon color={colors.primary} size={20} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="heading">{t(title)}</Txt>
        <Txt>{t(text, { contact: GRIEVANCE_CONTACT })}</Txt>
      </View>
    </Card>; })}
    {data && <Button label={t('downloadData')} icon={Download}
      onPress={() => data && void Share.share({ title: 'mehnatmoney-diary.csv', message: exportCsv(data, language) }).catch(() => undefined)} />}
  </Screen>;
}
