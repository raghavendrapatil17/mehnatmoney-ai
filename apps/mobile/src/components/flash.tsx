import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleAlert, CircleCheck, Volume2, X } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import type { EntryFormKind } from '@core/voiceEntry.ts';
import type { Attendance } from '@core/demoLedger.ts';
import { speak } from '@/lib/speech';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, fonts, radius, shadow } from '@/theme';
import { Txt } from './ui';

const warnings = new Set(['notSaved', 'syncFailed', 'offlineNow']);

/**
 * The message from the last action as a pop-up at the top of the screen. It hides itself after a few
 * seconds (longer for a spoken reply), and can be heard again or closed.
 */
export function FlashToast() {
  const { flash, setFlash } = useDiary();
  const { language } = useLanguage();
  const insets = useSafeAreaInsets();
  const shown = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!flash) return;
    Animated.spring(shown, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
    const timer = setTimeout(() => {
      Animated.timing(shown, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setFlash(null));
    }, flash.reply ? 15000 : 8000);
    return () => clearTimeout(timer);
  }, [flash, shown, setFlash]);

  if (!flash) return null;
  const warning = Boolean(flash.notice && warnings.has(flash.notice));
  const Icon = warning ? CircleAlert : CircleCheck;
  const tone = warning ? { bg: colors.marigoldSoft, fg: colors.onMarigoldSoft } : { bg: '#FFFFFF', fg: colors.settled };
  return <Animated.View pointerEvents="box-none" accessibilityLiveRegion="polite" style={[styles.wrap, { top: insets.top + 8, opacity: shown,
    transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }] }]}>
    <View style={[styles.toast, shadow, { backgroundColor: tone.bg }]}>
      <Icon color={tone.fg} size={24} />
      <View style={{ flex: 1, gap: 2 }}>
        {flash.notice && <Txt variant="bodyStrong" style={{ color: warning ? tone.fg : colors.ink }}>{t(flash.notice)}</Txt>}
        {flash.reply && <Txt style={{ color: colors.ink }}>{flash.reply}</Txt>}
        {flash.reply && <Pressable accessibilityRole="button" hitSlop={10} onPress={() => speak(flash.reply!, language)} style={styles.read}>
          <Volume2 color={colors.primary} size={18} /><Txt variant="label" style={{ color: colors.primary, fontFamily: fonts.bold }}>{t('read')}</Txt>
        </Pressable>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('dismiss')} hitSlop={12} onPress={() => setFlash(null)}>
        <X color={colors.muted} size={20} />
      </Pressable>
    </View>
  </Animated.View>;
}

export type Prefill = { kind?: EntryFormKind; employerId?: string; attendance?: Attendance; amount?: string; overtime?: string; day?: string; payment?: string };

/** Opens the entry form with some fields filled in; it is still reviewed and confirmed. */
export function openEntry(prefill: Prefill = {}) {
  router.push({ pathname: '/entry', params: { prefill: JSON.stringify(prefill) } });
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, zIndex: 50 },
  toast: {
    flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderRadius: radius.card, padding: 14,
    borderWidth: 1, borderColor: colors.line,
  },
  read: { flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 32 },
});
