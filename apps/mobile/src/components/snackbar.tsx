import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '@/theme';

type Action = { label: string; onPress: () => void };
type Snack = { id: number; text: string; action?: Action };
type SnackbarValue = { show: (text: string, action?: Action) => void };

const SnackbarContext = createContext<SnackbarValue>({ show: () => undefined });
export const useSnackbar = () => useContext(SnackbarContext);

/**
 * A short line at the bottom for small changes ("Language: தமிழ்", "Entry saved · Undo"). It leaves by itself;
 * results and spoken replies still use the pop-up at the top.
 */
export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [snack, setSnack] = useState<Snack | null>(null);
  const insets = useSafeAreaInsets();
  const shown = useRef(new Animated.Value(0)).current;
  const show = useCallback((text: string, action?: Action) => setSnack({ id: Date.now(), text, action }), []);

  useEffect(() => {
    if (!snack) return;
    Animated.timing(shown, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(shown, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => setSnack(null));
    }, snack.action ? 12000 : 6000);
    return () => clearTimeout(timer);
  }, [snack, shown]);

  const value = useMemo(() => ({ show }), [show]);
  return <SnackbarContext.Provider value={value}>
    {children}
    {snack && <Animated.View pointerEvents="box-none" accessibilityLiveRegion="polite"
      style={[styles.wrap, { bottom: insets.bottom + 96, opacity: shown,
        transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}>
      <View style={styles.snack}>
        <Text style={styles.text}>{snack.text}</Text>
        {snack.action && <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { snack.action!.onPress(); setSnack(null); }}>
          <Text style={styles.action}>{snack.action.label}</Text>
        </Pressable>}
      </View>
    </Animated.View>}
  </SnackbarContext.Provider>;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, zIndex: 40 },
  snack: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.ink, borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 12, minHeight: 52,
  },
  text: { flex: 1, color: '#FFFFFF', fontFamily: fonts.semibold, fontSize: 16 },
  action: { color: colors.marigold, fontFamily: fonts.bold, fontSize: 16 },
});
