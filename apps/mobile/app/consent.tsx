import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { INTRO_KEY, Intro } from '@/components/intro';
import { Logo } from '@/components/logo';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Info, Mic, ShieldCheck, type LucideIcon } from 'lucide-react-native';
import { languageNames, languages, t } from '@core/i18n.ts';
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
  const { busy, checking, error, connect, startDemo } = useDiary();
  const { language, setLanguage } = useLanguage();
  const [agreed, setAgreed] = useState(false);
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
        <View style={{ gap: 10 }} accessibilityRole="radiogroup" accessibilityLabel={t('chooseLanguage')}>
          <Txt variant="label">{t('chooseLanguage')}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {languages.map((item) => {
              const selected = item === language;
              return <Pressable key={item} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setLanguage(item)}
                style={[styles.language, selected && styles.languageSelected]}>
                <Text style={[styles.languageText, selected && { color: colors.primary }]}>{languageNames[item]}</Text>
              </Pressable>;
            })}
          </View>
        </View>

        {promises.map(({ icon: Icon, title, text, tone, fg }) => <View key={title} style={{ flexDirection: 'row', gap: 12 }}>
          <View style={[styles.promiseIcon, { backgroundColor: tone }]}><Icon color={fg} size={20} /></View>
          <Txt style={{ flex: 1 }}><Text style={{ fontFamily: fonts.bold }}>{t(title)} </Text>{t(text)}</Txt>
        </View>)}

        {supabase ? <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed(!agreed)}
          style={[styles.agree, agreed && { borderColor: colors.primary }]}>
          <View style={[styles.box, agreed && styles.boxChecked]}>{agreed && <Check color="#FFFFFF" size={18} strokeWidth={3} />}</View>
          <Txt variant="bodyStrong" style={{ flex: 1 }}>{t('consentAgree')}</Txt>
        </Pressable> : <Notice tone="grey"><Txt>{t('connectionSetup')}</Txt></Notice>}

        {error && <Notice tone="red"><Txt style={{ color: colors.dangerInk }}>{t(error)}</Txt></Notice>}

        <View style={{ gap: 10 }}>
          {supabase && <Button label={t(waiting ? 'connecting' : 'startDiaryShort')} disabled={!agreed || waiting} onPress={() => void start()} testID="start" />}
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
  language: { width: '31.5%', height: 56, borderRadius: radius.button, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  languageSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  languageText: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  promiseIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  agree: { minHeight: 60, borderRadius: radius.button, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  boxChecked: { backgroundColor: colors.primary },
});
