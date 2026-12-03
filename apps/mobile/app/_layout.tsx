import '@/polyfills';
import { startUsage } from '@/lib/usage';
import { useEffect, useRef } from 'react';
import { languageNames, t, type Language } from '@core/i18n.ts';
import { SnackbarProvider, useSnackbar } from '@/components/snackbar';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { useDiary } from '@/state/diary';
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
import { applyScreenshotSetting } from '@/lib/screenshots';
import { loadSpeakingLanguage } from '@/components/speaking-language';
import { loadSpeechSettings } from '@/lib/speech';
import { languages } from '@core/i18n.ts';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

function Routes() {
  const { ready, language } = useLanguage();
  const [fontsLoaded] = useFonts({ Hind_400Regular, Hind_500Medium, Hind_600SemiBold, Hind_700Bold });
  const loaded = ready && fontsLoaded;

  useEffect(() => {
    if (loaded) void SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded]);
  // Screenshots and screen recording are blocked unless the worker turned that off in Settings.
  useEffect(() => {
    void applyScreenshotSetting();
    void loadSpeakingLanguage();
    void loadSpeechSettings(languages);
    void startUsage();
  }, []);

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
    <LanguageSnack language={language} />
    <PartialGate />
  </LockGate>;
}

/**
 * While only recent entries are loaded, every screen except Home waits for the full diary, so no total is ever worked
 * out from part of the history.
 */
function PartialGate() {
  const { data } = useDiary();
  const pathname = usePathname();
  if (!data?.partial || pathname === '/') return null;
  return <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ground }]}>
    <ActivityIndicator color={colors.primary} size="large" />
  </View>;
}

/** "Language: தமிழ்" whenever the language changes (not on start-up). */
function LanguageSnack({ language }: { language: Language }) {
  const snackbar = useSnackbar();
  const last = useRef(language);
  useEffect(() => {
    if (last.current !== language) snackbar.show(t('languageChanged', { language: languageNames[language] }));
    last.current = language;
  }, [language, snackbar]);
  return null;
}

export default function RootLayout() {
  return <SafeAreaProvider>
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <DiaryProvider>
          <StatusBar style="dark" />
          <SnackbarProvider>
            <Routes />
          </SnackbarProvider>
        </DiaryProvider>
      </LanguageProvider>
    </QueryClientProvider>
  </SafeAreaProvider>;
}
