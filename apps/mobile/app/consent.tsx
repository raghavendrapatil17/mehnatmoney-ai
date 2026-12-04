import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { INTRO_KEY, Intro } from '@/components/intro';
import { Logo } from '@/components/logo';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, FileText, Info, Mic, ShieldCheck, Volume2, type LucideIcon } from 'lucide-react-native';
import { speak } from '@/lib/speech';
import { t } from '@core/i18n.ts';
import { LanguagePicker } from '@/components/language-picker';
import { RecoveryEnter } from '@/components/recovery';
import { Button, Notice, Txt } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, fonts, radius } from '@/theme';

const promises: { icon: LucideIcon; title: string; text: string; tone: string; fg: string }[] = [
  { icon: ShieldCheck, title: 'promiseOwnTitle', text: 'promiseOwnText', tone: colors.primarySoft, fg: colors.primary },
  { icon: Mic, title: 'promiseVoiceTitle', text: 'promiseVoiceText', tone: colors.marigoldSoft, fg: colors.onMarigoldSoft },
  { icon: Info, title: 'promiseLegalTitle', text: 'promiseLegalText', tone: '#EEF2EF', fg: colors.inkSoft },
];

/** PRD screen 1: language and consent (R1). Nothing is saved before the worker agrees. */
export default function Consent() {
  const { busy, checking, error, connect, startDemo, mode } = useDiary();
  // A saved diary was found after this screen opened: go straight in.
  useEffect(() => {
    if (mode === 'connected') router.replace('/');
  }, [mode]);
  const { language } = useLanguage();
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [adult, setAdult] = useState(false);
  const agreed = agreedTerms && adult;
  const [introSeen, setIntroSeen] = useState<boolean | null>(null);
  useEffect(() => {
    void AsyncStorage.getItem(INTRO_KEY).then((value) => setIntroSeen(value === '1'));
  }, []);
  const waiting = busy || checking;

  async function start() {
    if (await connect(language)) router.replace('/');
  }

  if (introSeen === null) return null;
  if (!introSeen) return <Intro onDone={() => setIntroSeen(true)} />;

  return <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.card }}>
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      <SafeAreaView edges={['top']} style={styles.hero}>
        <Logo size={64} />
        <View style={{ flex: 1 }}>
          <Txt variant="title" style={{ color: colors.primary, fontSize: 30, lineHeight: 36 }} accessibilityRole="header">{t('brand')}</Txt>
          <Txt variant="small">{t('tagline')}</Txt>
        </View>
      </SafeAreaView>

      <View style={{ padding: 20, gap: 18 }}>
        <View style={{ gap: 10 }}>
          <Txt variant="label">{t('chooseLanguage')}</Txt>
          <LanguagePicker variant="field" />
        </View>

        {/* The whole screen read aloud for people who cannot read it: the promises, then what ticking the boxes means. */}
        <Button label={t('consentListen')} icon={Volume2} variant="mic" onPress={() => speak([t('brand'),
          ...promises.map(({ title, text }) => t(title) + ' ' + t(text)), t('consentAgree'), t('consentAge'), t('consentRequired')].join('. '),
          language)} />

        {promises.map(({ icon: Icon, title, text, tone, fg }) => <View key={title} style={{ flexDirection: 'row', gap: 12 }}>
          <View style={[styles.promiseIcon, { backgroundColor: tone }]}><Icon color={fg} size={20} /></View>
          <Txt style={{ flex: 1 }}><Text style={{ fontFamily: fonts.bold }}>{t(title)} </Text>{t(text)}</Txt>
        </View>)}

        <Button label={t('privacyFull')} icon={FileText} variant="ghost" onPress={() => router.push('/privacy')} />

        {supabase ? <>
          {([[agreedTerms, setAgreedTerms, 'consentAgree'], [adult, setAdult, 'consentAge']] as const).map(([on, set, label]) =>
            <Pressable key={label} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => set(!on)}
              style={[styles.agree, on && { borderColor: colors.primary }]}>
              <View style={[styles.box, on && styles.boxChecked]}>{on && <Check color="#FFFFFF" size={18} strokeWidth={3} />}</View>
              <Txt variant="bodyStrong" style={{ flex: 1 }}>{t(label)}</Txt>
            </Pressable>)}
        </> : <Notice tone="grey"><Txt>{t('connectionSetup')}</Txt></Notice>}

        {error && <Notice tone="red"><Txt style={{ color: colors.dangerInk }}>{t(error)}</Txt></Notice>}

        <View style={{ gap: 10 }}>
          {supabase && <Button label={t(waiting ? 'connecting' : 'startDiaryShort')} disabled={!agreed || waiting} onPress={() => void start()} testID="start" />}
          {supabase && <RecoveryEnter />}
          <Button label={t('tryDemoFirst')} variant="ghost" disabled={waiting} testID="demo"
            onPress={() => { startDemo(); router.replace('/'); }} />
        </View>
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 4 },
  logo: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.marigold, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  logoText: { fontFamily: fonts.bold, fontSize: 30, color: colors.ink, lineHeight: 36 },
  promiseIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  agree: { minHeight: 60, borderRadius: radius.button, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  boxChecked: { backgroundColor: colors.primary },
});
