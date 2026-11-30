import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

/** The MehnatMoney mark: a white rupee on red, the same as the app icon. `framed` adds a white edge for dark backgrounds. */
export function Logo({ size = 40, framed }: { size?: number; framed?: boolean }) {
  const mark = <Svg width={size} height={size} viewBox="0 0 512 512" accessibilityElementsHidden importantForAccessibility="no">
    <Rect width={512} height={512} rx={112} fill="#C62828" />
    <Path d="M170 140h180M170 200h180M170 140c96 0 120 30 120 60s-40 70-120 70l140 120" fill="none" stroke="#FFFFFF"
      strokeWidth={38} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
  if (!framed) return mark;
  return <View style={{ padding: 4, borderRadius: size * 0.22 + 4, backgroundColor: '#FFFFFF', alignSelf: 'flex-start' }}>{mark}</View>;
}
