import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, Volume2 } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { cleanPhone, emptyProfile, occupations, type VoicePreference } from '@core/demoLedger.ts';
import { Logo } from '@/components/logo';
import { Button, Choice, Field, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { setVoicePreference, speak } from '@/lib/speech';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, fonts, radius } from '@/theme';

/** Creating the worker's account (name, mobile, work, reply voice), and editing it later from Settings. */
export default function ProfileScreen() {
  const setup = useLocalSearchParams<{ setup?: string }>().setup === '1';
  const { data, busy, saveProfile, skipProfile, setFlash } = useDiary();
  const { language } = useLanguage();
  const current = data?.profile ?? emptyProfile;
  const [name, setName] = useState(current.name);
  const [phone, setPhone] = useState(current.phone);
  const [occupation, setOccupation] = useState(current.occupation);
  const [voice, setVoice] = useState<VoicePreference>(current.voice);
  const [invalid, setInvalid] = useState(false);

  function hear(choice: VoicePreference) {
    setVoice(choice);
    setVoicePreference(choice);
    speak(t('voiceSample', { name: name.trim() || t('friend') }), language);
  }

  async function save() {
    const mobile = cleanPhone(phone);
    if (!name.trim() || !mobile) return setInvalid(true);
    setInvalid(false);
    if (!await saveProfile({ ...current, name: name.trim().slice(0, 80), phone: mobile, occupation, voice })) return;
    setVoicePreference(voice);
    if (setup) router.replace('/');
    else {
      setFlash({ notice: 'profileSaved' });
      router.back();
    }
  }

  return <Screen bottomSpace={40}>
    {setup ? <View style={styles.hero}>
      <Logo size={56} />
      <Txt variant="title" style={{ color: '#FFFFFF' }} accessibilityRole="header">{t('profileTitle')}</Txt>
      <Txt style={{ color: colors.onPrimarySoft }}>{t('profileIntro')}</Txt>
    </View> : <TopBar title={t('editProfile')} onBack={() => router.back()} />}

    <Field label={t('yourName')} value={name} onChangeText={setName} maxLength={80} autoComplete="name" />
    <Field label={t('phoneNumber')} hint={t('phoneHint')} value={phone} onChangeText={setPhone} keyboardType="phone-pad"
      maxLength={16} placeholder="98765 43210" autoComplete="tel" />
    <Choice label={t('workType')} value={occupation as (typeof occupations)[number] | ''} onChange={setOccupation}
      options={occupations.map((job) => ({ value: job, label: t('job_' + job) }))} />

    <View style={{ gap: 8 }}>
      <Txt variant="bodyStrong">{t('voiceChoice')}</Txt>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['female', 'male'] as const).map((choice) => {
          const selected = voice === choice;
          return <Pressable key={choice} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => hear(choice)}
            style={[styles.voice, selected && styles.voiceSelected]}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              {selected && <Check color={colors.primary} size={18} />}
              <Text style={[styles.voiceLabel, selected && { color: colors.primary }]}>{t(choice === 'female' ? 'voiceFemale' : 'voiceMale')}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <Volume2 color={colors.muted} size={14} /><Txt variant="label">{t('testVoice')}</Txt>
            </View>
          </Pressable>;
        })}
      </View>
    </View>

    {invalid && <Notice tone="red">{t('profileInvalid')}</Notice>}
    <Button label={t(setup ? 'saveProfile' : 'saveChanges')} icon={Check} disabled={busy} onPress={() => void save()} />
    {setup && <Button label={t('skipForNow')} variant="ghost" onPress={() => { skipProfile(); router.replace('/'); }} />}
  </Screen>;
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, borderRadius: radius.hero, padding: 20, gap: 10 },
  voice: {
    flex: 1, minHeight: 64, borderRadius: radius.control, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  voiceSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  voiceLabel: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
});
