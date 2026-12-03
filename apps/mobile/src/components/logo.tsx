import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/** The pages, ₹ and microphone of the mark on a 512 grid. `small` leaves out fine detail for 40 px and below. */
export function LogoMark({ small }: { small?: boolean }) {
  return <>
    <Rect x={140} y={92} width={250} height={318} rx={28} fill="#CFE6D9" transform="rotate(7 265 251)" />
    {!small && <Rect x={128} y={104} width={260} height={330} rx={28} fill="#0A3322" opacity={0.45} />}
    <Rect x={118} y={92} width={260} height={330} rx={28} fill="#FFFFFF" />
    <Rect x={118} y={92} width={44} height={330} rx={22} fill="#E3F1E8" />
    {!small && [150, 257, 364].map((y) => <Circle key={y} cx={140} cy={y} r={7} fill="#9CC9B0" />)}
    <Path d={RUPEE} fill="none" stroke="#0E5A3A" strokeWidth={small ? 36 : 30} strokeLinecap="round" strokeLinejoin="round" />
    {!small && <Path d="M190 378h105M190 404h70" fill="none" stroke="#CFE6D9" strokeWidth={10} strokeLinecap="round" />}
    <MicBadge />
  </>;
}

export const RUPEE = 'M200 160h108M200 205h108M200 160c70 0 88 22 88 45s-30 52-88 52l100 86';

export function MicBadge() {
  return <>
    <Circle cx={372} cy={392} r={64} fill="#0E5A3A" />
    <Circle cx={372} cy={392} r={54} fill="#F2A516" />
    <Rect x={360} y={360} width={24} height={42} rx={12} fill="#0B3D29" />
    <Path d="M348 392a24 24 0 0 0 48 0M372 416v12" fill="none" stroke="#0B3D29" strokeWidth={8} strokeLinecap="round" />
  </>;
}

/** The MehnatMoney mark, the same as the app icon. `framed` adds a white edge for dark backgrounds. */
export function Logo({ size = 40, framed }: { size?: number; framed?: boolean }) {
  const small = size <= 40;
  const mark = <Svg width={size} height={size} viewBox="0 0 512 512" accessibilityElementsHidden importantForAccessibility="no">
    <Defs><LinearGradient id="logo-bg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#11704A" /><Stop offset="1" stopColor="#0B3D29" /></LinearGradient></Defs>
    <Rect width={512} height={512} rx={112} fill={small ? '#0E5A3A' : 'url(#logo-bg)'} />
    <LogoMark small={small} />
  </Svg>;
  if (!framed) return mark;
  return <View style={{ padding: 4, borderRadius: size * 0.22 + 4, backgroundColor: '#FFFFFF', alignSelf: 'flex-start' }}>{mark}</View>;
}
