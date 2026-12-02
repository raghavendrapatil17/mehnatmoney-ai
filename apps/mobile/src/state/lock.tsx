// Shows the lock screen when the app opens, and when it comes back after more than a minute away.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '@core/i18n.ts';
import { Logo } from '@/components/logo';
import { PinPad } from '@/components/pinpad';
import { Txt } from '@/components/ui';
import {
  checkPin, clearWrongPins, fingerprintOn, lockEnabled, lockoutSeconds, recordWrongPin, removeLock, unlockWithFingerprint, unlockWithPhone,
} from '@/lib/lock';
import { colors } from '@/theme';

const AWAY_MS = 60_000;

type LockValue = { enabled: boolean; refresh: () => Promise<void> };
const LockContext = createContext<LockValue>({ enabled: false, refresh: async () => undefined });
export const useLock = () => useContext(LockContext);

export function LockGate({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  const [locked, setLocked] = useState(true);
  const [checked, setChecked] = useState(false);
  const away = useRef<number | null>(null);

  const refresh = useCallback(async () => setEnabled(await lockEnabled()), []);

  useEffect(() => {
    void lockEnabled().then((on) => {
      setEnabled(on);
      setLocked(on);
      setChecked(true);
    });
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') away.current = Date.now();
      if (state === 'active' && away.current && Date.now() - away.current > AWAY_MS) {
        void lockEnabled().then((on) => { if (on) setLocked(true); });
      }
      if (state === 'active') away.current = null;
    });
    return () => subscription.remove();
  }, []);

  if (!checked) return null;
  return <LockContext.Provider value={{ enabled, refresh }}>
    {children}
    {enabled && locked && <View style={StyleSheet.absoluteFill}>
      <LockScreen onUnlock={() => setLocked(false)} onReset={async () => {
        await removeLock();
        setEnabled(false);
        setLocked(false);
      }} />
    </View>}
  </LockContext.Provider>;
}

function LockScreen({ onUnlock, onReset }: { onUnlock: () => void; onReset: () => Promise<void> }) {
  const [pin, setPin] = useState('');
  const [wrong, setWrong] = useState(false);
  const [wait, setWait] = useState(0);
  const [fingerprint, setFingerprint] = useState(false);

  const unlock = useCallback(() => {
    void clearWrongPins();
    onUnlock();
  }, [onUnlock]);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const scan = useCallback(async () => {
    setScanNote(null);
    const result = await unlockWithFingerprint(t('unlockTitle'), t('usePin'));
    if (result === 'ok') return unlock();
    if (result === 'lockout') setScanNote(t('fingerprintLockout'));
    else if (result === 'unavailable') setScanNote(t('fingerprintUnavailable'));
    else if (result === 'failed') setScanNote(t('fingerprintFailed'));
  }, [unlock]);
  useEffect(() => {
    void lockoutSeconds().then(setWait);
  }, []);

  useEffect(() => {
    // Ask only once the app is really in front, a moment after the lock screen shows; Android cancels earlier prompts.
    let timer: ReturnType<typeof setTimeout> | undefined;
    void fingerprintOn().then((on) => {
      setFingerprint(on);
      if (on) timer = setTimeout(() => {
        if (AppState.currentState === 'active') void scan();
      }, 450);
    });
    return () => clearTimeout(timer);
  }, [scan]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function done(value: string) {
    if (await lockoutSeconds() > 0) return setPin('');
    if (await checkPin(value)) return unlock();
    setWrong(true);
    setPin('');
    setWait(await recordWrongPin());
  }

  return <SafeAreaView style={styles.screen}>
    <View style={{ alignItems: 'center', gap: 12 }}>
      <Logo size={64} framed />
      <Txt variant="title" style={{ color: '#FFFFFF' }} accessibilityRole="header">{t('unlockTitle')}</Txt>
      <Txt style={{ color: colors.onPrimarySoft }}>
        {wait > 0 ? t('lockedOut', { seconds: wait }) : wrong ? t('wrongPin') + ' ' + t('enterPin') : t('enterPin')}
      </Txt>
      {scanNote && <Txt variant="small" style={{ color: colors.marigold, textAlign: 'center' }}>{scanNote}</Txt>}
    </View>
    <PinPad dark value={pin} onChange={(value) => { setWrong(false); setPin(value); }} onDone={(value) => void done(value)}
      disabled={wait > 0} onFingerprint={fingerprint ? () => void scan() : undefined}
      shuffle attempt={wrong ? Date.now() : 0} wrong={wrong} />
    <Pressable accessibilityRole="button" hitSlop={10} onPress={() => void unlockWithPhone(t('forgotPinNote')).then((ok) => { if (ok) void clearWrongPins().then(onReset); })}>
      <Txt variant="bodyStrong" style={{ color: colors.marigold, textAlign: 'center' }}>{t('forgotPin')}</Txt>
      <Txt variant="small" style={{ color: colors.onPrimarySoft, textAlign: 'center' }}>{t('forgotPinNote')}</Txt>
    </Pressable>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'space-evenly', padding: 24 },
});
