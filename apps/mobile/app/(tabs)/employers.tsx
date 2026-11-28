import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, UserPlus } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { formatMoney } from '@core/format.ts';
import { Avatar, Button, Card, Screen, TopBar, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

/** PRD screen 5 (list): everyone the worker works for, with what each owes. */
export default function Employers() {
  const { data } = useDiary();
  const { language } = useLanguage();
  if (!data) return <Screen><Txt>{t('loading')}</Txt></Screen>;
  const employers = data.employers.filter((employer) => !employer.archived);

  return <Screen>
    <TopBar title={t('employers')} />
    <Button label={t('addEmployer')} icon={UserPlus} variant="quick" onPress={() => router.push('/employer/new')} />
    {employers.length === 0 && <Card><Txt>{t('emptyEmployers')}</Txt></Card>}
    {employers.map((employer) => {
      const balance = data.balances[employer.id] ?? { pending: 0, advance: 0 };
      return <Pressable key={employer.id} accessibilityRole="button" onPress={() => router.push(`/employer/${employer.id}`)}>
        <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Avatar name={employer.name} />
          <View style={{ flex: 1 }}>
            <Txt variant="heading">{employer.name}</Txt>
            <Txt variant="small">{employer.rate ? t('perDay', { amount: formatMoney(employer.rate, language) }) : t('noRate')}</Txt>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt variant="label">{t(balance.advance ? 'advanceHeld' : 'pending')}</Txt>
            <Txt variant="amountM">{formatMoney(balance.advance || balance.pending, language)}</Txt>
          </View>
          <ChevronRight color={colors.muted} size={22} />
        </Card>
      </Pressable>;
    })}
  </Screen>;
}
