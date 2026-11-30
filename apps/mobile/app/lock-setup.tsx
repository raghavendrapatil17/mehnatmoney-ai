import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { t } from '@core/i18n.ts';
import { PinPad } from '@/components/pinpad';
import { Notice, Screen, TopBar, Txt } from '@/components/ui';
import { setPin } from '@/lib/lock';
import { useDiary } from '@/state/diary';
import { useLock } from '@/state/lock';

/** Choosing the app-lock PIN: typed twice, so a slip of the finger does not lock the worker out. */
export default function LockSetup() {
  const { setFlash } = useDiary();
  const { refresh } = useLock();
  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPinValue] = useState('');
  const [mismatch, setMismatch] = useState(false);

  async function done(value: string) {
    if (!first) {
      setFirst(value);
      setPinValue('');
      return;
    }
    if (value !== first) {
      setMismatch(true);
      setFirst(null);
      setPinValue('');
      return;
    }
    await setPin(value);
    await refresh();
    setFlash({ notice: 'lockOn' });
    router.back();
  }

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('appLock')} onBack={() => router.back()} />
    <View style={{ alignItems: 'center', gap: 8, marginVertical: 12 }}>
      <Txt variant="heading">{t(first ? 'confirmPin' : 'setPin')}</Txt>
      <Txt variant="small">{t('appLockNote')}</Txt>
    </View>
    {mismatch && <Notice tone="red"><Txt>{t('pinMismatch')}</Txt></Notice>}
    <PinPad value={pin} onChange={(value) => { setMismatch(false); setPinValue(value); }} onDone={(value) => void done(value)} />
  </Screen>;
}
