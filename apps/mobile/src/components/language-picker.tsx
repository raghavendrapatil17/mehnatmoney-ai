// The app language as a dropdown: one button shows the current language; tapping it opens the full list.
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, ChevronDown, Languages } from 'lucide-react-native';
import { languageNames, languages, t } from '@core/i18n.ts';
import { Txt } from '@/components/ui';
import { useLanguage } from '@/state/language';
import { colors, fonts, radius } from '@/theme';

export function LanguagePicker({ variant = 'pill' }: { variant?: 'pill' | 'field' }) {
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const field = variant === 'field';
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={t('chooseLanguage') + ': ' + languageNames[language]}
      accessibilityHint={t('language')} onPress={() => setOpen(true)} style={field ? styles.field : styles.pill}>
      {field && <Languages color={colors.primary} size={22} />}
      <Text style={[styles.current, field && { flex: 1, fontSize: 20 }]} numberOfLines={1}>{languageNames[language]}</Text>
      <ChevronDown color={colors.ink} size={field ? 22 : 18} />
    </Pressable>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent>
      <Pressable style={styles.backdrop} accessibilityLabel={t('cancel')} onPress={() => setOpen(false)} />
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <View style={styles.handle} />
        <Txt variant="heading" accessibilityRole="header" style={{ paddingHorizontal: 20, paddingBottom: 8 }}>{t('chooseLanguage')}</Txt>
        <View accessibilityRole="radiogroup">
          {languages.map((item) => {
            const selected = item === language;
            return <Pressable key={item} accessibilityRole="radio" accessibilityState={{ selected }}
              onPress={() => { setLanguage(item); setOpen(false); }}
              style={({ pressed }) => [styles.row, selected && { backgroundColor: colors.primarySoft }, pressed && { opacity: 0.7 }]}>
              <Text style={[styles.rowText, selected && { color: colors.primary }]}>{languageNames[item]}</Text>
              {selected && <Check color={colors.primary} size={24} strokeWidth={2.6} />}
            </Pressable>;
          })}
        </View>
      </SafeAreaView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  field: {
    minHeight: 60, paddingHorizontal: 16, borderRadius: radius.control, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  current: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8, paddingBottom: 12 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, marginBottom: 12 },
  row: { minHeight: 60, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowText: { fontFamily: fonts.bold, fontSize: 20, color: colors.ink },
});
