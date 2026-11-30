import { router } from 'expo-router';
import { t } from '@core/i18n.ts';
import { PinChooser } from '@/components/pin-chooser';
import { Screen, TopBar } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { useLock } from '@/state/lock';

/** Choosing (or changing) the 6-digit app-lock PIN, typed twice. The fingerprint is on by default where the phone has one. */
export default function LockSetup() {
  const { setFlash } = useDiary();
  const { refresh } = useLock();
  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('appLock')} onBack={() => router.back()} />
    <PinChooser onDone={async () => {
      await refresh();
      setFlash({ notice: 'lockOn' });
      router.back();
    }} />
  </Screen>;
}
