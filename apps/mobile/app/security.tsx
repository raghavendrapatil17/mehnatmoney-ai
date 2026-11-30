import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Bell, ShieldCheck } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { Button, Card, Screen, Txt } from '@/components/ui';
import { setNotify } from '@/lib/reminder';
import { useLock } from '@/state/lock';
import { colors } from '@/theme';
import { PinChooser } from '@/components/pin-chooser';
import { SECURITY_DONE } from '@/lib/lock';

/** First run, after the account: the app lock (6-digit PIN and fingerprint) and reminders, both on by default. */
export default function Security() {
  const { refresh } = useLock();
  const [step, setStep] = useState<'pin' | 'notify'>('pin');

  async function finish() {
    await AsyncStorage.setItem(SECURITY_DONE, '1');
    router.replace('/');
  }

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    {step === 'pin' ? <>
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', borderTopWidth: 4, borderTopColor: colors.brand }}>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <ShieldCheck color={colors.primary} size={26} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="heading" accessibilityRole="header">{t('securityTitle')}</Txt>
          <Txt variant="small">{t('securityText')}</Txt>
        </View>
      </Card>
      <PinChooser onDone={async () => {
        await refresh();
        setStep('notify');
      }} />
      <Button label={t('later')} variant="ghost" onPress={() => setStep('notify')} />
    </> : <>
      <Card style={{ alignItems: 'center', gap: 14, paddingVertical: 28 }}>
        <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.marigoldSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Bell color={colors.onMarigoldSoft} size={40} />
        </View>
        <Txt variant="title" accessibilityRole="header" style={{ textAlign: 'center' }}>{t('notifyTitle')}</Txt>
        <Txt style={{ textAlign: 'center' }}>{t('notifyText')}</Txt>
      </Card>
      <Button label={t('allowNotify')} icon={Bell} onPress={() => void (async () => {
        for (const kind of ['daily', 'weekly', 'unpaid'] as const) await setNotify(kind, true);
        await finish();
      })()} />
      <Button label={t('later')} variant="ghost" onPress={() => void finish()} />
    </>}
  </Screen>;
}
