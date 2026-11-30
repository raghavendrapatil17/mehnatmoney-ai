import { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, Pencil, PiggyBank, Trash2, UserPlus } from 'lucide-react-native';
import { parsePaise } from '@core/demoLedger.ts';
import { formatMoney, paiseToInput } from '@core/format.ts';
import { reminderOn, setReminder } from '@/lib/reminder';
import { languageNames, languages, t } from '@core/i18n.ts';
import { todayInKolkata } from '@core/demoLedger.ts';
import { diaryMonth } from '../../../../supabase/functions/_shared/diaryDates.ts';
import { FlashBanner } from '@/components/flash';
import { Avatar, Button, Card, Field, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, fonts, radius } from '@/theme';

/** PRD screen 7: language, sample data, and Delete my data (R12). */
export default function Settings() {
  const { mode, data, busy, leave, addSample, clearDemo, deleteEverything, setFlash, saveProfile } = useDiary();
  const profile = data?.profile;
  const [goal, setGoal] = useState(profile?.goal ? paiseToInput(profile.goal) : '');
  const [goalError, setGoalError] = useState(false);
  const [reminder, setReminderState] = useState<'on' | 'off' | 'denied'>('off');
  useEffect(() => {
    void reminderOn().then((on) => setReminderState(on ? 'on' : 'off'));
  }, []);

  async function storeGoal(value: string) {
    const paise = value.trim() ? parsePaise(value) : 0;
    if (paise === null || !profile) return setGoalError(true);
    setGoalError(false);
    if (await saveProfile({ ...profile, goal: paise })) setGoal(paise ? paiseToInput(paise) : '');
  }
  const { language, setLanguage } = useLanguage();
  const [confirming, setConfirming] = useState(false);
  const sampleName = t('sampleEmployerName');
  const hasSample = data?.employers.some((employer) => employer.name === sampleName) ?? false;
  const connected = mode === 'connected';

  async function erase() {
    if (connected) {
      if (await deleteEverything()) {
        setFlash({ notice: 'accountDeleted' });
        router.replace('/consent');
      }
      return;
    }
    if (await clearDemo()) {
      setConfirming(false);
      setFlash({ notice: 'deleted' });
    }
  }

  async function seed() {
    if (await addSample(sampleName, diaryMonth('last_month', todayInKolkata()))) {
      setFlash({ notice: 'sampleAdded' });
      router.push('/summary');
    }
  }

  return <Screen>
    <TopBar title={t('settings')} />
    <FlashBanner />
    {profile && <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={profile.name || '?'} size={52} />
        <View style={{ flex: 1 }}>
          <Txt variant="heading" numberOfLines={1}>{profile.name || t('profile')}</Txt>
          <Txt variant="small">{[profile.phone && '+91 ' + profile.phone.slice(0, 5) + ' ' + profile.phone.slice(5),
            profile.occupation && t('job_' + profile.occupation), t(profile.voice === 'male' ? 'voiceMale' : 'voiceFemale')]
            .filter(Boolean).join(' · ')}</Txt>
        </View>
      </View>
      <Button label={t(profile.name ? 'editProfile' : 'profileTitle')} icon={Pencil} variant="secondary" onPress={() => router.push('/profile')} />
    </Card>}

    {profile && <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <PiggyBank color={colors.onMarigoldSoft} size={24} /><Txt variant="heading">{t('savingsGoal')}</Txt>
      </View>
      <Field label={t('goalAmount')} hint={t('goalHint')} value={goal} onChangeText={setGoal} keyboardType="decimal-pad" placeholder="2000" />
      {goalError && <Notice tone="red"><Txt>{t('invalid')}</Txt></Notice>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={t('setGoal')} style={{ flex: 2 }} disabled={busy} onPress={() => void storeGoal(goal)} />
        {profile.goal > 0 && <Button label={t('removeGoal')} variant="secondary" style={{ flex: 1 }} disabled={busy} onPress={() => void storeGoal('')} />}
      </View>
      {profile.goal > 0 && <Txt variant="bodyStrong">{t('savingsGoal')}: {formatMoney(profile.goal, language)}</Txt>}
    </Card>}

    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Bell color={colors.primary} size={24} />
        <View style={{ flex: 1 }}>
          <Txt variant="heading">{t('reminder')}</Txt>
          <Txt variant="small">{t('reminderNote')}</Txt>
        </View>
        <Switch accessibilityLabel={t('reminder')} value={reminder === 'on'} trackColor={{ true: colors.primary }}
          onValueChange={(on) => void setReminder(on).then(setReminderState)} />
      </View>
      {reminder === 'denied' && <Notice tone="red"><Txt>{t('reminderDenied')}</Txt></Notice>}
    </Card>

    <Card>
      <Txt variant="heading">{t('language')}</Txt>
      <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">
        {languages.map((item) => <Pressable key={item} accessibilityRole="radio" accessibilityState={{ selected: language === item }}
          onPress={() => setLanguage(item)} style={{
            flex: 1, minHeight: 56, borderRadius: radius.control, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
            borderColor: language === item ? colors.primary : colors.lineStrong, backgroundColor: language === item ? colors.primarySoft : colors.card,
          }}>
          <Txt style={{ fontFamily: fonts.bold, fontSize: 18, color: language === item ? colors.primary : colors.ink }}>{languageNames[item]}</Txt>
        </Pressable>)}
      </View>
      <Txt variant="small">{t(connected ? 'connectedNotice' : 'privacy')}</Txt>
      {!connected && supabase && <Button label={t('startDiaryShort')} variant="secondary" onPress={() => { leave(); router.replace('/consent'); }} />}
    </Card>

    {connected && !hasSample && <Card>
      <Txt variant="heading">{t('addSample')}</Txt>
      <Txt variant="small">{t('sampleNote')}</Txt>
      <Button label={t(busy ? 'connecting' : 'addSample')} icon={UserPlus} variant="quick" disabled={busy} onPress={() => void seed()} />
    </Card>}

    <Card style={{ borderColor: '#F3C5C0' }}>
      <Txt variant="heading">{t(connected ? 'deleteAccount' : 'clear')}</Txt>
      {!confirming ? <Button label={t(connected ? 'deleteAccount' : 'clear')} icon={Trash2} variant="danger" disabled={busy}
        onPress={() => setConfirming(true)} /> : <>
        <Notice tone="red"><Txt style={{ color: colors.dangerInk }}>{t(connected ? 'confirmDeleteAccount' : 'confirmClear')}</Txt></Notice>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setConfirming(false)} />
          <Button label={t(connected ? 'deleteAccount' : 'clear')} variant="danger" style={{ flex: 2 }} disabled={busy} onPress={() => void erase()} />
        </View>
      </>}
    </Card>
  </Screen>;
}
