// Start-up animation (about 2 seconds): the diary pages rise, the ₹ writes itself, the microphone pops in and sends
// out voice rings. Plays while fonts and settings load; a tap skips it, and it is skipped when Reduce motion is on.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { MicBadge, RUPEE } from '@/components/logo';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const SIZE = 200;
const RUPEE_LENGTH = 620; // a little longer than the ₹ path, so it starts fully hidden
const at = (value: number) => (value / 512) * SIZE;

export function AnimatedSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const pages = useRef(new Animated.Value(0)).current;
  const rupee = useRef(new Animated.Value(0)).current;
  const mic = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const [played, setPlayed] = useState(false);
  const leaving = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        pages.setValue(1); rupee.setValue(1); mic.setValue(1);
        setPlayed(true);
        return;
      }
      Animated.sequence([
        Animated.timing(pages, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(rupee, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.spring(mic, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
        Animated.timing(ring, { toValue: 1, duration: 600, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start(() => setPlayed(true));
    });
    return () => { cancelled = true; };
  }, [pages, rupee, mic, ring]);

  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    Animated.timing(fade, { toValue: 0, duration: 250, useNativeDriver: true }).start(onDone);
  };
  useEffect(() => {
    if (played && ready) leave();
  });

  const micOrigin = { transformOrigin: `${(372 / 512) * 100}% ${(392 / 512) * 100}%` };
  return <Animated.View style={[StyleSheet.absoluteFill, styles.back, { opacity: fade }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Pressable style={styles.center} onPress={() => { if (ready) leave(); }}>
      <View style={{ width: SIZE, height: SIZE }}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: pages, transform: [{ translateY: pages.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>
          <Svg width={SIZE} height={SIZE} viewBox="0 0 512 512">
            <Rect x={140} y={92} width={250} height={318} rx={28} fill="#CFE6D9" transform="rotate(7 265 251)" />
            <Rect x={128} y={104} width={260} height={330} rx={28} fill="#0A3322" opacity={0.45} />
            <Rect x={118} y={92} width={260} height={330} rx={28} fill="#FFFFFF" />
            <Rect x={118} y={92} width={44} height={330} rx={22} fill="#E3F1E8" />
            {[150, 257, 364].map((y) => <Circle key={y} cx={140} cy={y} r={7} fill="#9CC9B0" />)}
            <Path d="M190 378h105M190 404h70" fill="none" stroke="#CFE6D9" strokeWidth={10} strokeLinecap="round" />
          </Svg>
        </Animated.View>
        <Svg width={SIZE} height={SIZE} viewBox="0 0 512 512" style={StyleSheet.absoluteFill}>
          <AnimatedPath d={RUPEE} fill="none" stroke="#0E5A3A" strokeWidth={30} strokeLinecap="round" strokeLinejoin="round"
            strokeDasharray={[RUPEE_LENGTH, RUPEE_LENGTH]}
            strokeDashoffset={rupee.interpolate({ inputRange: [0, 1], outputRange: [RUPEE_LENGTH, 0] })} />
        </Svg>
        {[0, 0.35].map((delay) => <Animated.View key={delay} style={[styles.ring, {
          opacity: ring.interpolate({ inputRange: [0, delay, 1], outputRange: [0, 0.8, 0] }),
          transform: [{ scale: ring.interpolate({ inputRange: [0, delay, 1], outputRange: [1, 1, 1.9 - delay] }) }],
        }]} />)}
        <Animated.View style={[StyleSheet.absoluteFill, micOrigin, { transform: [{ scale: mic }] }]}>
          <Svg width={SIZE} height={SIZE} viewBox="0 0 512 512"><MicBadge /></Svg>
        </Animated.View>
      </View>
    </Pressable>
  </Animated.View>;
}

const styles = StyleSheet.create({
  back: { backgroundColor: '#0E5A3A', zIndex: 100, elevation: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', left: at(372 - 54), top: at(392 - 54), width: at(108), height: at(108), borderRadius: at(54), borderWidth: 3, borderColor: '#F2A516' },
});
