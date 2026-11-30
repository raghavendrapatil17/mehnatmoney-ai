import '@/polyfills';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Hind_400Regular, Hind_500Medium, Hind_600SemiBold, Hind_700Bold, useFonts } from '@expo-google-fonts/hind';
import { DiaryProvider } from '@/state/diary';
import { LanguageProvider, useLanguage } from '@/state/language';
import { colors } from '@/theme';
import { LockGate } from '@/state/lock';
import { FlashToast } from '@/components/flash';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

function Routes() {
  const { ready, language } = useLanguage();
  const [fontsLoaded] = useFonts({ Hind_400Regular, Hind_500Medium, Hind_600SemiBold, Hind_700Bold });
  const loaded = ready && fontsLoaded;

  useEffect(() => {
    if (loaded) void SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded]);

  if (!loaded) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ground }}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>;
  }

  // The key re-renders every screen in the new language.
  return <LockGate>
    <Stack key={language} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}>
      <Stack.Screen name="voice" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      <Stack.Screen name="entry" options={{ presentation: 'modal' }} />
    </Stack>
    <FlashToast />
  </LockGate>;
}

export default function RootLayout() {
  return <SafeAreaProvider>
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <DiaryProvider>
          <StatusBar style="dark" />
          <Routes />
        </DiaryProvider>
      </LanguageProvider>
    </QueryClientProvider>
  </SafeAreaProvider>;
}
