// "Khata Green" design system, from the approved design canvas. Every screen takes its values from here.
import { Platform, StyleSheet } from 'react-native';

export const colors = {
  primary: '#0E5A3A', // money, totals, the Confirm action
  primaryDark: '#0B3D29', // listening screen
  primarySoft: '#E3F1E8', // quick actions, selected states
  onPrimarySoft: '#CFE6D9', // secondary text on primary
  marigold: '#F2A516', // only the microphone
  marigoldSoft: '#FFF4DA',
  onMarigoldSoft: '#6B4600',
  ink: '#14231B',
  inkSoft: '#3D4A43',
  muted: '#56665D',
  ground: '#F4F6F3',
  card: '#FFFFFF',
  line: '#E1E8E3',
  lineStrong: '#CFD8D2',
  danger: '#B42318',
  dangerSoft: '#FEF3F2',
  dangerInk: '#912018',
  settled: '#067647',
  settledSoft: '#ECFDF3',
  whatsapp: '#128C4B',
  brand: '#C62828', // unpaid and alert accents
  brandSoft: '#FDECEC',
} as const;

/** Hind covers Devanagari and Latin in one family. */
export const fonts = {
  regular: 'Hind_400Regular',
  medium: 'Hind_500Medium',
  semibold: 'Hind_600SemiBold',
  bold: 'Hind_700Bold',
} as const;

export const radius = { chip: 15, control: 14, button: 16, card: 18, hero: 24, sheet: 28 } as const;
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28 } as const;
/** Minimum touch target, in dp. */
export const touch = 48;

export const type = StyleSheet.create({
  amount: { fontFamily: fonts.bold, fontSize: 44, lineHeight: 50, color: colors.ink, fontVariant: ['tabular-nums'] },
  amountM: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, color: colors.ink, fontVariant: ['tabular-nums'] },
  title: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 32, color: colors.ink },
  heading: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 25, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 25, color: colors.ink },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 25, color: colors.ink },
  small: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.muted },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, color: colors.muted },
  tab: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
});

export const shadow = Platform.select({
  android: { elevation: 3 },
  default: { shadowColor: '#14231B', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
});
