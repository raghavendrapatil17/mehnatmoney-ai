import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import Tabs, { type BottomTabBarProps } from 'expo-router/tabs';
import { CalendarDays, House, Mic, Users, Wallet, type LucideIcon } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SECURITY_DONE } from '@/lib/lock';
import { useDiary } from '@/state/diary';
import { setVoicePreference } from '@/lib/speech';
import { colors, fonts, shadow } from '@/theme';

const icons: Record<string, { icon: LucideIcon; label: string }> = {
  index: { icon: House, label: 'tabHome' },
  employers: { icon: Users, label: 'employers' },
  summary: { icon: CalendarDays, label: 'summaryNav' },
  money: { icon: Wallet, label: 'moneyTab' },
};

/** Four tabs with the microphone raised in the middle, on every main screen. */
function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const tab = (index: number) => {
    const route = state.routes[index];
    const { icon: Icon, label } = icons[route.name];
    const focused = state.index === index;
    const color = focused ? colors.primary : colors.muted;
    return <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }}
      onPress={() => { if (!focused) navigateToTab(route.key); }} style={styles.tab}>
      <Icon color={color} size={24} strokeWidth={2} />
      <Text numberOfLines={1} style={[styles.label, { color, fontFamily: focused ? fonts.bold : fonts.semibold }]}>{t(label)}</Text>
    </Pressable>;
  };
  return <View style={[styles.bar, { paddingBottom: insets.bottom, height: 72 + insets.bottom }]}>
    {tab(0)}{tab(1)}
    <View style={styles.tab}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('speakEntry')} testID="mic"
        onPress={() => router.push('/voice')} style={({ pressed }) => [styles.mic, shadow, pressed && { transform: [{ scale: 0.96 }] }]}>
        <Mic color={colors.ink} size={30} strokeWidth={2.2} />
      </Pressable>
    </View>
    {tab(2)}{tab(3)}
  </View>;
}

export default function TabsLayout() {
  const { mode, checking, data, profileSkipped } = useDiary();
  const voice = data?.profile.voice ?? 'female';
  useEffect(() => setVoicePreference(voice), [voice]);
  const [securityDone, setSecurityDone] = useState<boolean | null>(null);
  useEffect(() => {
    void AsyncStorage.getItem(SECURITY_DONE).then((value) => setSecurityDone(value === '1'));
  }, [data?.profile.name, profileSkipped]);
  // While a saved login is being restored, wait (the start-up animation covers this) instead of asking for consent again.
  if (!mode && checking) return <View style={{ flex: 1, backgroundColor: '#0E5A3A' }} />;
  if (!mode) return <Redirect href="/consent" />;
  // A new diary first asks for the worker's name and mobile number (or "Skip for now").
  if (data && !data.profile.name && !profileSkipped) return <Redirect href="/profile?setup=1" />;
  // Then the app lock and reminders, on by default (each can be left for later).
  if (data && securityDone === false) return <Redirect href="/security" />;
  return <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
    <Tabs.Screen name="index" />
    <Tabs.Screen name="employers" />
    <Tabs.Screen name="summary" />
    <Tabs.Screen name="money" />
  </Tabs>;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 56 },
  label: { fontSize: 12, lineHeight: 16 },
  mic: {
    width: 68, height: 68, borderRadius: 34, marginTop: -30, backgroundColor: colors.marigold,
    alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: colors.ground,
  },
});
