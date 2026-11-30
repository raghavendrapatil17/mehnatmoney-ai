import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HandCoins, Mic, PiggyBank, ShieldCheck, type LucideIcon } from 'lucide-react-native';
import { languageNames, languages, t } from '@core/i18n.ts';
import { Logo } from '@/components/logo';
import { Button, Txt } from '@/components/ui';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

export const INTRO_KEY = 'intro-seen';

const slides: { icon: LucideIcon; title: string; text: string; accent?: boolean }[] = [
  { icon: Mic, title: 'intro1Title', text: 'intro1Text', accent: true },
  { icon: HandCoins, title: 'intro2Title', text: 'intro2Text' },
  { icon: PiggyBank, title: 'intro3Title', text: 'intro3Text' },
  { icon: ShieldCheck, title: 'intro4Title', text: 'intro4Text' },
];

/** What the app is, in four short screens, on first launch. White ground, green for actions, marigold and red as accents. */
export function Intro({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const { language, setLanguage } = useLanguage();
  const slide = slides[index];
  const last = index === slides.length - 1;
  const finish = () => void AsyncStorage.setItem(INTRO_KEY, '1').then(onDone);
  const nextLanguage = languages[(languages.indexOf(language) + 1) % languages.length];

  return <SafeAreaView style={styles.screen}>
    <View style={styles.header}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Logo size={36} /><Txt variant="heading" style={{ color: colors.primary }}>{t('brand')}</Txt>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('language')} onPress={() => setLanguage(nextLanguage)} style={styles.pill}>
        <Txt variant="bodyStrong">{languageNames[language]}</Txt>
      </Pressable>
    </View>

    <View style={styles.body} accessibilityLiveRegion="polite">
      <View style={styles.halo}>
        <View style={[styles.circle, { backgroundColor: slide.accent ? colors.marigold : colors.primary }]}>
          <slide.icon color={slide.accent ? colors.ink : '#FFFFFF'} size={56} strokeWidth={1.8} />
        </View>
        <View style={[styles.spark, { top: 22, right: 18, backgroundColor: colors.marigold }]} />
        <View style={[styles.spark, { bottom: 26, left: 14, width: 12, height: 12, backgroundColor: colors.brand }]} />
      </View>
      <Txt variant="title" accessibilityRole="header" style={{ textAlign: 'center', fontSize: 28, lineHeight: 34 }}>{t(slide.title)}</Txt>
      <Txt style={{ textAlign: 'center', color: colors.muted, fontSize: 18, lineHeight: 26 }}>{t(slide.text)}</Txt>
    </View>

    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {slides.map((item, at) => <View key={item.title} style={[styles.dot, at === index && styles.dotOn]} />)}
      </View>
      <Button label={t(last ? 'introStart' : 'introNext')} onPress={() => (last ? finish() : setIndex(index + 1))} />
      {!last && <Button label={t('introSkip')} variant="ghost" onPress={finish} />}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.card, paddingHorizontal: 24, paddingVertical: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: colors.lineStrong, justifyContent: 'center' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 },
  halo: { width: 176, height: 176, borderRadius: 88, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  circle: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  spark: { position: 'absolute', width: 16, height: 16, borderRadius: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.lineStrong },
  dotOn: { width: 28, backgroundColor: colors.primary },
});

