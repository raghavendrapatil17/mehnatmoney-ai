import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { t } from '@core/i18n.ts';
import { PinPad } from '@/components/pinpad';
import { Notice, Txt } from '@/components/ui';
import { fingerprintAvailable, setFingerprint, setPin } from '@/lib/lock';
import { colors } from '@/theme';

/** Two rounds of the PIN pad, then the fingerprint switch; used here and in the first-run security step. */
export function PinChooser({ onDone }: { onDone: () => Promise<void> | void }) {
  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPinValue] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [canFingerprint, setCanFingerprint] = useState(false);
  const [useFingerprint, setUseFingerprint] = useState(true);
  useEffect(() => {
    void fingerprintAvailable().then(setCanFingerprint);
  }, []);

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
      setAttempt((count) => count + 1);
      return;
    }
    await setPin(value);
    await setFingerprint(canFingerprint && useFingerprint);
    await onDone();
  }

  return <View style={{ gap: 18 }}>
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Txt variant="heading">{t(first ? 'confirmPin' : 'setPin')}</Txt>
      <Txt variant="small" style={{ textAlign: 'center' }}>{t('appLockNote')}</Txt>
    </View>
    {mismatch && <Notice tone="red"><Txt>{t('pinMismatch')}</Txt></Notice>}
    <PinPad value={pin} attempt={attempt} wrong={mismatch} onChange={(value) => { setMismatch(false); setPinValue(value); }}
      onDone={(value) => void done(value)} />
    {canFingerprint && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8 }}>
      <Txt variant="bodyStrong" style={{ flex: 1 }}>{t('useFingerprint')}</Txt>
      <Switch accessibilityLabel={t('useFingerprint')} value={useFingerprint} onValueChange={setUseFingerprint} trackColor={{ true: colors.primary }} />
    </View>}
  </View>;
}
