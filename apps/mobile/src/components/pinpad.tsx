import { useMemo, useRef, useEffect } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Delete, Fingerprint } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { colors, fonts } from '@/theme';

/** The ten digits in random places, so the PIN cannot be learned by watching which keys are pressed. */
function shuffled() {
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  for (let index = digits.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [digits[index], digits[other]] = [digits[other], digits[index]];
  }
  return digits;
}

/**
 * PIN dots and a large number pad. `shuffle` moves the digits every time the pad appears and after each
 * attempt (`attempt` changes). `wrong` shakes the dots.
 */
export function PinPad({ value, onChange, onDone, onFingerprint, disabled, dark, length = 6, shuffle, attempt = 0, wrong }: {
  value: string; onChange: (value: string) => void; onDone: (pin: string) => void; onFingerprint?: () => void;
  disabled?: boolean; dark?: boolean; length?: number; shuffle?: boolean; attempt?: number; wrong?: boolean;
}) {
  const ink = dark ? '#FFFFFF' : colors.ink;
  const order = useMemo(() => (shuffle ? shuffled() : ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']), [shuffle, attempt]);
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!wrong) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    Animated.sequence([10, -10, 8, -8, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 55, useNativeDriver: true }))).start();
  }, [wrong, attempt, shake]);

  function press(digit: string) {
    if (disabled || value.length >= length) return;
    void Haptics.selectionAsync().catch(() => undefined);
    const next = value + digit;
    onChange(next);
    if (next.length === length) onDone(next);
  }
  const key = (label: string) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    onPress={() => press(label)} style={({ pressed }) => [styles.key, dark && styles.keyDark, pressed && styles.pressed, disabled && { opacity: 0.4 }]}>
    <Text style={[styles.keyText, { color: ink }]}>{label}</Text>
  </Pressable>;

  return <View style={{ gap: 26, alignItems: 'center' }}>
    <Animated.View style={{ flexDirection: 'row', gap: 14, transform: [{ translateX: shake }] }} accessibilityLabel={`${value.length} / ${length}`}>
      {Array.from({ length }, (_, index) => <View key={index} style={[styles.dot, { borderColor: dark ? 'rgba(255,255,255,0.7)' : colors.inkSoft },
        index < value.length && { backgroundColor: dark ? colors.marigold : colors.primary, borderColor: dark ? colors.marigold : colors.primary }]} />)}
    </Animated.View>
    <View style={styles.pad}>
      {order.slice(0, 9).map(key)}
      {onFingerprint ? <Pressable accessibilityRole="button" accessibilityLabel={t('fingerprintUnlock')} onPress={onFingerprint}
        style={[styles.key, styles.action]}><Fingerprint color={dark ? colors.marigold : colors.primary} size={32} /></Pressable>
        : <View style={[styles.key, styles.action]} />}
      {key(order[9])}
      <Pressable accessibilityRole="button" accessibilityLabel={t('deletePin')} onPress={() => onChange(value.slice(0, -1))}
        style={[styles.key, styles.action]}><Delete color={ink} size={28} /></Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', width: 300, gap: 18, justifyContent: 'center' },
  key: { width: 82, height: 82, borderRadius: 41, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  keyDark: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  action: { backgroundColor: 'transparent', borderWidth: 0 },
  pressed: { transform: [{ scale: 0.94 }], opacity: 0.75 },
  keyText: { fontFamily: fonts.bold, fontSize: 32 },
});
