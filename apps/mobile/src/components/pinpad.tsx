import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Delete, Fingerprint } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { colors, fonts } from '@/theme';

/** Four dots and a large number pad. Calls onDone with the 4 digits. */
export function PinPad({ value, onChange, onDone, onFingerprint, disabled, dark }: {
  value: string; onChange: (value: string) => void; onDone: (pin: string) => void;
  onFingerprint?: () => void; disabled?: boolean; dark?: boolean;
}) {
  const ink = dark ? '#FFFFFF' : colors.ink;
  function press(digit: string) {
    if (disabled || value.length >= 4) return;
    void Haptics.selectionAsync().catch(() => undefined);
    const next = value + digit;
    onChange(next);
    if (next.length === 4) onDone(next);
  }
  const key = (label: string) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    onPress={() => press(label)} style={({ pressed }) => [styles.key, dark && styles.keyDark, pressed && { opacity: 0.6 }]}>
    <Text style={[styles.keyText, { color: ink }]}>{label}</Text>
  </Pressable>;
  return <View style={{ gap: 28, alignItems: 'center' }}>
    <View style={{ flexDirection: 'row', gap: 18 }} accessibilityLabel={`${value.length} / 4`}>
      {[0, 1, 2, 3].map((index) => <View key={index} style={[styles.dot, { borderColor: ink },
        index < value.length && { backgroundColor: dark ? colors.marigold : colors.primary, borderColor: dark ? colors.marigold : colors.primary }]} />)}
    </View>
    <View style={styles.pad}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(key)}
      {onFingerprint ? <Pressable accessibilityRole="button" accessibilityLabel={t('fingerprintUnlock')} onPress={onFingerprint}
        style={[styles.key, dark && styles.keyDark]}><Fingerprint color={ink} size={30} /></Pressable> : <View style={styles.key} />}
      {key('0')}
      <Pressable accessibilityRole="button" accessibilityLabel={t('deletePin')} onPress={() => onChange(value.slice(0, -1))}
        style={[styles.key, dark && styles.keyDark]}><Delete color={ink} size={28} /></Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', width: 288, gap: 18, justifyContent: 'center' },
  key: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  keyDark: { backgroundColor: 'rgba(255,255,255,0.12)' },
  keyText: { fontFamily: fonts.bold, fontSize: 30 },
});
