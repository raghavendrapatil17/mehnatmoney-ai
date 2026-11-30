import { Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import {
  AlarmClock, BookOpenText, CalendarDays, CloudOff, FileText, Landmark, Lock, Mic, PencilLine, PiggyBank, Scale, ShieldCheck, Users, Volume2,
  Wallet, type LucideIcon,
} from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { Card, Screen, TopBar, Txt } from '@/components/ui';
import { speak } from '@/lib/speech';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

const features: { key: string; icon: LucideIcon; to: Href; bg: string; fg: string }[] = [
  { key: 'voice', icon: Mic, to: '/voice', bg: colors.marigoldSoft, fg: colors.onMarigoldSoft },
  { key: 'manual', icon: PencilLine, to: '/entry', bg: colors.primarySoft, fg: colors.primary },
  { key: 'employers', icon: Users, to: '/employers', bg: colors.primarySoft, fg: colors.primary },
  { key: 'money', icon: Wallet, to: '/money', bg: colors.brandSoft, fg: colors.brand },
  { key: 'goal', icon: PiggyBank, to: '/settings', bg: colors.marigoldSoft, fg: colors.onMarigoldSoft },
  { key: 'calendar', icon: CalendarDays, to: '/calendar', bg: colors.primarySoft, fg: colors.primary },
  { key: 'summary', icon: BookOpenText, to: '/summary', bg: colors.primarySoft, fg: colors.primary },
  { key: 'compare', icon: Scale, to: '/compare', bg: colors.primarySoft, fg: colors.primary },
  { key: 'statement', icon: FileText, to: '/employers', bg: colors.primarySoft, fg: colors.primary },
  { key: 'unpaid', icon: AlarmClock, to: '/', bg: colors.brandSoft, fg: colors.brand },
  { key: 'week', icon: Volume2, to: '/', bg: colors.marigoldSoft, fg: colors.onMarigoldSoft },
  { key: 'schemes', icon: Landmark, to: '/schemes', bg: colors.primarySoft, fg: colors.primary },
  { key: 'lock', icon: Lock, to: '/settings', bg: colors.primarySoft, fg: colors.primary },
  { key: 'offline', icon: CloudOff, to: '/', bg: colors.primarySoft, fg: colors.primary },
  { key: 'privacy', icon: ShieldCheck, to: '/privacy', bg: colors.primarySoft, fg: colors.primary },
];

/** Every feature, what it does, and where to try it. */
export default function Guide() {
  const { language } = useLanguage();
  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('featureGuide')} onBack={() => router.back()} />
    <Txt variant="small">{t('featureGuideIntro')}</Txt>
    {features.map(({ key, icon: Icon, to, bg, fg }) => <Card key={key} style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon color={fg} size={22} />
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <Txt variant="heading">{t(`f_${key}_title`)}</Txt>
        <Txt>{t(`f_${key}_text`)}</Txt>
        <View style={{ flexDirection: 'row', gap: 20 }}>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push(to)}>
            <Txt variant="bodyStrong" style={{ color: colors.primary }}>{t('tryIt')} →</Txt>
          </Pressable>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => speak(t(`f_${key}_title`) + '. ' + t(`f_${key}_text`), language)}
            style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
            <Volume2 color={colors.muted} size={16} /><Txt variant="label">{t('read')}</Txt>
          </Pressable>
        </View>
      </View>
    </Card>)}
  </Screen>;
}
