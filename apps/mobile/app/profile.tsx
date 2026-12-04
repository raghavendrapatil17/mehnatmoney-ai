import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, Volume2 } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { cleanPhone, emptyProfile, occupations, typedPhone, validName, type VoicePreference } from '@core/demoLedger.ts';
import { TextInput } from 'react-native';
import { Logo } from '@/components/logo';
import { SayButton } from '@/components/say-button';
import { jobIcons } from '@/lib/choice-icons';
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
  const badStart = phone.length > 0 && !/^[6-9]/.test(phone);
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
    if (!validName(name) || !mobile) return setInvalid(true);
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
      <View style={{ flex: 1 }}>
        <Txt variant="title" accessibilityRole="header">{t('profileTitle')}</Txt>
        <Txt variant="small">{t('profileIntro')}</Txt>
      </View>
    </View> : <TopBar title={t('editProfile')} onBack={() => router.back()} />}

    <Field label={t('yourName')} value={name} onChangeText={setName} maxLength={80} autoComplete="name" />
    <SayButton language={language} onText={setName} />
    <View style={{ gap: 6 }}>
      <Txt variant="bodyStrong">{t('phoneNumber')}</Txt>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={styles.prefix}><Text style={styles.prefixText}>+91</Text></View>
        <TextInput accessibilityLabel={t('phoneNumber')} value={phone} keyboardType="number-pad" autoComplete="tel"
          placeholder={t('phonePlaceholder')} placeholderTextColor={colors.muted}
          onChangeText={(text) => setPhone(typedPhone(text))}
          style={[styles.phone, badStart && { borderColor: colors.danger }]} />
      </View>
      <Txt variant="small" style={badStart && { color: colors.danger }}>
        {badStart ? t('phoneStart') : phone.length && phone.length < 10 ? t('phoneDigits', { count: phone.length }) : t('phoneHint')}
      </Txt>
    </View>
    <Choice label={t('workType')} value={occupation as (typeof occupations)[number] | ''} onChange={setOccupation}
      options={occupations.map((job) => ({ value: job, label: t('job_' + job), icon: jobIcons[job] }))} />

    <View style={{ gap: 8 }}>
      <Txt variant="bodyStrong">{t('voiceChoice')}</Txt>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['female', 'male'] as const).map((choice) => {
          const selected = voice === choice;
          return <Pressable key={choice} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => hear(choice)}
            style={[styles.voice, selected && styles.voiceSelected]}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <View style={[styles.avatar, { backgroundColor: choice === 'female' ? '#F9E0EC' : '#DDF0F8' }]}>
                <Text style={{ fontSize: 24 }}>{choice === 'female' ? '👩' : '👨'}</Text>
              </View>
            </View>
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

    {invalid && <Notice tone="red"><Txt>{!validName(name) ? t('nameInvalid') : t('profileInvalid')}</Txt></Notice>}
    <Button label={t(setup ? 'saveProfile' : 'saveChanges')} icon={Check} disabled={busy} onPress={() => void save()} />
    {setup && <Button label={t('skipForNow')} variant="ghost" onPress={() => { skipProfile(); router.replace('/'); }} />}
  </Screen>;
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.card, borderRadius: radius.hero, padding: 18,
    borderWidth: 1, borderColor: colors.line, borderTopWidth: 4, borderTopColor: colors.brand,
  },
  prefix: { minWidth: 64, borderRadius: radius.control, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.ground, alignItems: 'center', justifyContent: 'center' },
  prefixText: { fontFamily: fonts.bold, fontSize: 20, color: colors.ink },
  phone: {
    flex: 1, minHeight: 56, borderRadius: radius.control, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card,
    paddingHorizontal: 14, fontFamily: fonts.semibold, fontSize: 20, color: colors.ink, letterSpacing: 1,
  },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  voice: {
    flex: 1, minHeight: 64, paddingVertical: 12, borderRadius: radius.control, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  voiceSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  voiceLabel: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
});
