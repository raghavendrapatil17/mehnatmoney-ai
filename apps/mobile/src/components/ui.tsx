// Building blocks of the Khata Green design system. Screens compose these; they never restyle them ad hoc.
import type { ReactNode } from 'react';
import {
  Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ChevronLeft, type LucideIcon } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { colors, fonts, radius, shadow, space, touch, type } from '@/theme';

type Variant = keyof typeof type;

export function Txt({ variant = 'body', style, children, ...rest }: {
  variant?: Variant; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number; accessibilityRole?: 'header' | 'text';
}) {
  return <Text style={[type[variant], style]} {...rest}>{children}</Text>;
}

/** A full screen: safe area, ground colour, scrolling content with the standard padding and gap. */
export function Screen({ children, scroll = true, bottomSpace = 120, background = colors.ground, edges = ['top'] }: {
  children: ReactNode; scroll?: boolean; bottomSpace?: number; background?: string; edges?: ('top' | 'bottom')[];
}) {
  const content = { padding: space.xl, gap: space.l, paddingBottom: bottomSpace };
  return <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: background }}>
    {scroll
      ? <ScrollView contentContainerStyle={content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      : <View style={[content, { flex: 1 }]}>{children}</View>}
  </SafeAreaView>;
}

export function TopBar({ title, onBack, right }: { title?: string; onBack?: () => void; right?: ReactNode }) {
  return <View style={styles.topBar}>
    {onBack && <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('goBack')} hitSlop={8} style={styles.iconButton}>
      <ChevronLeft color={colors.ink} size={26} />
    </Pressable>}
    {title ? <Txt variant="title" style={{ flex: 1 }} accessibilityRole="header">{title}</Txt> : <View style={{ flex: 1 }} />}
    {right}
  </View>;
}

type ButtonVariant = 'primary' | 'secondary' | 'quick' | 'danger' | 'ghost' | 'whatsapp' | 'mic';
const buttonColors: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.primary, fg: '#FFFFFF' },
  secondary: { bg: colors.card, fg: colors.ink, border: colors.lineStrong },
  quick: { bg: colors.primarySoft, fg: colors.primary },
  danger: { bg: colors.danger, fg: '#FFFFFF' },
  ghost: { bg: 'transparent', fg: colors.primary },
  whatsapp: { bg: colors.whatsapp, fg: '#FFFFFF' },
  mic: { bg: colors.marigold, fg: colors.ink },
};

export function Button({ label, onPress, variant = 'primary', icon: Icon, disabled, style, stacked, accessibilityLabel, testID }: {
  label: string; onPress: () => void; variant?: ButtonVariant; icon?: LucideIcon; disabled?: boolean;
  style?: StyleProp<ViewStyle>; stacked?: boolean; accessibilityLabel?: string; testID?: string;
}) {
  const palette = buttonColors[variant];
  return <Pressable
    testID={testID}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel ?? label}
    accessibilityState={{ disabled }}
    disabled={disabled}
    onPress={() => {
      if (variant === 'primary' || variant === 'danger') void Haptics.selectionAsync().catch(() => undefined);
      onPress();
    }}
    style={({ pressed }) => [
      styles.button,
      stacked && styles.buttonStacked,
      { backgroundColor: palette.bg, borderColor: palette.border ?? 'transparent', borderWidth: palette.border ? 2 : 0 },
      (pressed || disabled) && { opacity: disabled ? 0.45 : 0.85 },
      style,
    ]}>
    {Icon && <Icon color={palette.fg} size={stacked ? 22 : 20} strokeWidth={2.2} />}
    <Text numberOfLines={2} style={[styles.buttonLabel, stacked && styles.buttonLabelStacked, { color: palette.fg }]}>{label}</Text>
  </Pressable>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

type Tone = 'green' | 'red' | 'marigold' | 'settled' | 'grey';
const tones: Record<Tone, { bg: string; fg: string }> = {
  green: { bg: colors.primarySoft, fg: colors.primary },
  red: { bg: colors.dangerSoft, fg: colors.dangerInk },
  marigold: { bg: colors.marigoldSoft, fg: colors.onMarigoldSoft },
  settled: { bg: colors.settledSoft, fg: '#05603A' },
  grey: { bg: '#EEF2EF', fg: colors.inkSoft },
};

export function Chip({ label, tone = 'green', icon: Icon }: { label: string; tone?: Tone; icon?: LucideIcon }) {
  return <View style={[styles.chip, { backgroundColor: tones[tone].bg }]}>
    {Icon && <Icon color={tones[tone].fg} size={14} strokeWidth={2.4} />}
    <Text style={[styles.chipLabel, { color: tones[tone].fg }]}>{label}</Text>
  </View>;
}

export function Notice({ children, tone = 'green', icon: Icon }: { children: ReactNode; tone?: Tone; icon?: LucideIcon }) {
  return <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: tones[tone].bg }]}>
    {Icon && <Icon color={tones[tone].fg} size={20} strokeWidth={2.2} />}
    <View style={{ flex: 1, gap: 2 }}>{children}</View>
  </View>;
}

const avatarPalette = [
  { bg: '#E8E4FB', fg: '#4B3BA6' }, { bg: '#FDE7D7', fg: '#9A3D0C' }, { bg: '#DDF0F8', fg: '#0B5876' },
  { bg: '#F9E0EC', fg: '#8E1F5B' }, { bg: '#E6F2D9', fg: '#3E6512' },
];

/** First letter of a name, keeping a Hindi vowel sign with it ("सु" not "स"). */
export function initials(name: string) {
  const chars = Array.from(name.trim());
  if (!chars.length) return '?';
  return chars[1] && /\p{M}/u.test(chars[1]) ? chars[0] + chars[1] : chars[0].toUpperCase();
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const sum = Array.from(name).reduce((total, char) => total + char.charCodeAt(0), 0);
  const palette = avatarPalette[sum % avatarPalette.length];
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontFamily: fonts.bold, fontSize: size * 0.42, color: palette.fg }}>{initials(name)}</Text>
  </View>;
}

/** A label above a big number. */
export function Stat({ label, value, inverse, style }: { label: string; value: string; inverse?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.stat, inverse && { backgroundColor: 'rgba(255,255,255,0.10)' }, style]}>
    <Txt variant="label" style={inverse && { color: colors.onPrimarySoft }}>{label}</Txt>
    <Txt variant="amountM" style={inverse && { color: '#FFFFFF' }}>{value}</Txt>
  </View>;
}

export function AmountRow({ label, value, strong, last }: { label: string; value: string; strong?: boolean; last?: boolean }) {
  return <View style={[styles.amountRow, !last && { borderBottomWidth: 1, borderBottomColor: colors.line }]}>
    <Txt variant={strong ? 'bodyStrong' : 'body'} style={[{ color: colors.inkSoft }, strong && { color: colors.primary }]}>{label}</Txt>
    <Txt variant="amountM" style={[strong && { color: colors.primary, fontSize: 26, lineHeight: 32 }]}>{value}</Txt>
  </View>;
}

export function Field({ label, hint, ...input }: TextInputProps & { label: string; hint?: string }) {
  return <View style={{ gap: 6 }}>
    <Txt variant="bodyStrong">{label}</Txt>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} style={styles.input} {...input} />
    {hint && <Txt variant="small">{hint}</Txt>}
  </View>;
}

/** Large pill choices instead of dropdowns: one tap, readable without typing. */
export function Choice<T extends string>({ label, options, value, onChange, columns = 2 }: {
  label: string; options: { value: T; label: string; icon?: LucideIcon }[]; value: T | ''; onChange: (value: T) => void; columns?: number;
}) {
  return <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
    <Txt variant="bodyStrong">{label}</Txt>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((option) => {
        const selected = option.value === value;
        return <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ selected }}
          onPress={() => onChange(option.value)}
          style={[styles.choice, { width: `${100 / columns - 2}%` }, option.icon && { paddingVertical: 8, gap: 4 }, selected && styles.choiceSelected]}>
          {option.icon && <option.icon color={selected ? colors.primary : colors.inkSoft} size={24} />}
          <Text style={[styles.choiceLabel, selected && { color: colors.primary }]} numberOfLines={2}>{option.label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: touch },
  iconButton: { width: touch, height: touch, borderRadius: touch / 2, alignItems: 'center', justifyContent: 'center', marginLeft: -12 },
  button: { minHeight: 56, borderRadius: radius.button, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 },
  buttonStacked: { flexDirection: 'column', minHeight: 64, gap: 2, paddingHorizontal: 6, borderRadius: radius.control },
  buttonLabel: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, textAlign: 'center' },
  buttonLabelStacked: { fontSize: 14, lineHeight: 18 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, padding: space.l, gap: space.m },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: 12, borderRadius: radius.chip, alignSelf: 'flex-start' },
  chipLabel: { fontFamily: fonts.bold, fontSize: 13 },
  notice: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: radius.control, padding: 12 },
  stat: { flex: 1, backgroundColor: colors.ground, borderRadius: radius.control, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 54 },
  input: {
    minHeight: 56, borderRadius: radius.control, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card,
    paddingHorizontal: 14, fontFamily: fonts.semibold, fontSize: 20, color: colors.ink,
  },
  choice: {
    minHeight: 56, borderRadius: radius.control, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
  },
  choiceSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  choiceLabel: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, textAlign: 'center' },
});

export { shadow };
