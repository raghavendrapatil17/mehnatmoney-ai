import { useEffect, useState } from 'react';
import { useSnackbar } from '@/components/snackbar';
import { Linking, Pressable, Switch, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { GRIEVANCE_CONTACT } from '@core/privacy.ts';
import { Bell, BookOpenText, ChevronRight, DatabaseBackup, Landmark, Languages, LifeBuoy, Pencil, PiggyBank, Scale, ShieldCheck, Trash2, UserPlus, UserRound, Users } from 'lucide-react-native';
import * as Notifications from 'expo-notifications';
import { parsePaise } from '@core/demoLedger.ts';
import { formatMoney, paiseToInput } from '@core/format.ts';
import { isOn, setNotify, type Kind } from '@/lib/reminder';
import { fingerprintAvailable, fingerprintOn, removeLock, setFingerprint, unlockWithFingerprint } from '@/lib/lock';
import { useLock } from '@/state/lock';
import { screenshotsBlocked, setScreenshotsBlocked } from '@/lib/screenshots';
import { Lock } from 'lucide-react-native';
import { SpeakingLanguageChoice } from '@/components/speaking-language';
import { LanguagePicker } from '@/components/language-picker';
import { RecoveryEnter, RecoveryMake } from '@/components/recovery';
import { MinWageSetting } from '@/components/min-wage';
import { VoiceChoice } from '@/components/voice-choice';
import { UsageSwitch } from '@/components/usage-switch';
import { FamilyLinkCard, InviteCard } from '@/components/family-link';
import { t } from '@core/i18n.ts';
import { todayInKolkata } from '@core/demoLedger.ts';
import { diaryMonth } from '../../../supabase/functions/_shared/diaryDates.ts';
import { Avatar, Button, Card, Field, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

/** PRD screen 7: language, sample data, and Delete my data (R12). */
const groups = [
  { id: 'account', icon: UserRound, title: 'setAccount', note: 'setAccountNote' },
  { id: 'privacy', icon: ShieldCheck, title: 'setPrivacy', note: 'setPrivacyNote' },
  { id: 'notifications', icon: Bell, title: 'setNotify', note: 'setNotifyNote' },
  { id: 'language', icon: Languages, title: 'setLanguage', note: 'setLanguageNote' },
  { id: 'money', icon: PiggyBank, title: 'setMoney', note: 'setMoneyNote' },
  { id: 'help', icon: LifeBuoy, title: 'setHelp', note: 'setHelpNote' },
] as const;

export default function Settings() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const { mode, data, busy, leave, addSample, clearDemo, deleteEverything, setFlash, saveProfile } = useDiary();
  const profile = data?.profile;
  const snackbar = useSnackbar();
  const [goal, setGoal] = useState(profile?.goal ? paiseToInput(profile.goal) : '');
  const [goalError, setGoalError] = useState(false);
  const [notify, setNotifyState] = useState<Record<Kind, 'on' | 'off' | 'denied'>>({ daily: 'off', weekly: 'off', unpaid: 'off', payday: 'off' });
  const lock = useLock();
  const [canFingerprint, setCanFingerprint] = useState(false);
  const [blockShots, setBlockShots] = useState(true);
  useEffect(() => {
    void screenshotsBlocked().then(setBlockShots);
  }, []);
  const [fingerprint, setFingerprintState] = useState(false);
  useEffect(() => {
    void Promise.all((['daily', 'weekly', 'unpaid', 'payday'] as const).map(async (kind) => [kind, await isOn(kind) ? 'on' : 'off'] as const))
      .then((pairs) => setNotifyState(Object.fromEntries(pairs) as Record<Kind, 'on' | 'off'>));
    void fingerprintAvailable().then(setCanFingerprint);
    void fingerprintOn().then(setFingerprintState);
  }, [lock.enabled]);
  const toggle = (kind: Kind, on: boolean) =>
    void setNotify(kind, on).then((state) => setNotifyState((current) => ({ ...current, [kind]: state })));

  async function storeGoal(value: string) {
    const paise = value.trim() ? parsePaise(value) : 0;
    if (paise === null || !profile) return setGoalError(true);
    setGoalError(false);
    if (await saveProfile({ ...profile, goal: paise })) {
      setGoal(paise ? paiseToInput(paise) : '');
      snackbar.show(t('goalSaved'));
    }
  }
  const { language } = useLanguage();
  const [confirming, setConfirming] = useState(false);
  const sampleName = t('sampleEmployerName');
  const hasSample = data?.employers.some((employer) => employer.name === sampleName) ?? false;
  const connected = mode === 'connected';

  async function erase() {
    if (connected) {
      if (await deleteEverything()) {
        // Nothing of the deleted diary stays on the phone: reminders and the app lock go too.
        await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
        await removeLock().then(lock.refresh).catch(() => undefined);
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

  // Settings as a short list of groups (like WhatsApp); each group opens its own page.
  if (!section) return <Screen>
    <TopBar title={t('settings')} onBack={() => router.back()} />
    {profile && <Pressable accessibilityRole="button" onPress={() => router.push('/profile')}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={profile.name || '?'} size={52} />
        <View style={{ flex: 1 }}>
          <Txt variant="heading" numberOfLines={1}>{profile.name || t('profile')}</Txt>
          <Txt variant="small" numberOfLines={1}>{[profile.phone && '+91 ' + profile.phone.slice(0, 5) + ' ' + profile.phone.slice(5),
            profile.occupation && t('job_' + profile.occupation), t(profile.voice === 'male' ? 'voiceMale' : 'voiceFemale')].filter(Boolean).join(' · ')}</Txt>
        </View>
        <ChevronRight color={colors.muted} size={22} />
      </Card>
    </Pressable>}
    <Card style={{ paddingVertical: 4, gap: 0 }}>
      {groups.map(({ id, icon: Icon, title, note }, index) => <Pressable key={id} accessibilityRole="button" accessibilityLabel={t(title)}
        onPress={() => router.push({ pathname: '/settings', params: { section: id } })}
        style={({ pressed }) => [{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10,
          borderTopWidth: index ? 1 : 0, borderTopColor: colors.line }, pressed && { opacity: 0.6 }]}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon color={colors.primary} size={20} /></View>
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong">{t(title)}</Txt>
          <Txt variant="small" numberOfLines={1}>{t(note)}</Txt>
        </View>
        <ChevronRight color={colors.muted} size={20} />
      </Pressable>)}
    </Card>
  </Screen>;

  const group = groups.find((item) => item.id === section);
  return <Screen>
    <TopBar title={group ? t(group.title) : t('settings')} onBack={() => router.back()} />
    {section === 'account' && <>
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
    <RecoveryMake />
    {supabase && <RecoveryEnter warning={connected} />}
    <Button label={t('backup')} icon={DatabaseBackup} variant="secondary" onPress={() => router.push('/backup')} />
    {supabase && <FamilyLinkCard />}
    <Card>
      <Txt variant="small">{t(connected ? 'connectedNotice' : 'privacy')}</Txt>
      {!connected && supabase && <Button label={t('startDiaryShort')} variant="secondary" onPress={() => { leave(); router.replace('/consent'); }} />}
    </Card>
    </>}
    {section === 'privacy' && <>
    <UsageSwitch />
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Lock color={colors.primary} size={24} />
        <View style={{ flex: 1 }}>
          <Txt variant="heading">{t('appLock')}</Txt>
          <Txt variant="small">{t('appLockNote')}</Txt>
        </View>
        <Switch accessibilityLabel={t('appLock')} value={lock.enabled} trackColor={{ true: colors.primary }}
          onValueChange={(on) => {
            if (on) router.push('/lock-setup');
            else void removeLock().then(lock.refresh).then(() => setFlash({ notice: 'lockOff' }));
          }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong">{t('blockScreenshots')}</Txt>
          <Txt variant="small">{t('blockScreenshotsNote')}</Txt>
        </View>
        <Switch accessibilityLabel={t('blockScreenshots')} value={blockShots} trackColor={{ true: colors.primary }}
          onValueChange={(on) => void setScreenshotsBlocked(on).then(() => setBlockShots(on))} />
      </View>
      <Txt variant="small" style={{ color: colors.settled }}>{t('encryptedNote')}</Txt>
      {lock.enabled && <Button label={t('newPin')} variant="secondary" onPress={() => router.push('/lock-setup')} />}
      {lock.enabled && canFingerprint && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Txt variant="bodyStrong" style={{ flex: 1 }}>{t('useFingerprint')}</Txt>
        <Switch accessibilityLabel={t('useFingerprint')} value={fingerprint} trackColor={{ true: colors.primary }}
          onValueChange={(on) => void (async () => {
            // Turning it on asks for a real fingerprint first, so it is known to work before the app relies on it.
            if (on) {
              const result = await unlockWithFingerprint(t('useFingerprint'), t('cancel'));
              if (result !== 'ok') {
                if (result !== 'cancelled') setFlash({ reply: t(result === 'lockout' ? 'fingerprintLockout' : result === 'unavailable' ? 'fingerprintUnavailable' : 'fingerprintFailed') });
                return;
              }
            }
            await setFingerprint(on);
            setFingerprintState(on);
          })()} />
      </View>}
    </Card>
    <Button label={t('privacyTitle')} icon={ShieldCheck} variant="secondary" onPress={() => router.push('/privacy')} />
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
    </>}
    {section === 'notifications' && <>
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Bell color={colors.primary} size={24} /><Txt variant="heading">{t('notifications')}</Txt>
      </View>
      {([['daily', 'reminder', 'reminderNote'], ['weekly', 'weeklySummary', 'weeklyNote'], ['unpaid', 'unpaidAlerts', 'unpaidAlertsNote'], ['payday', 'paydayReminders', 'paydayNote']] as const)
        .map(([kind, title, note]) => <View key={kind} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Txt variant="bodyStrong">{t(title)}</Txt>
            <Txt variant="small">{t(note)}</Txt>
          </View>
          <Switch accessibilityLabel={t(title)} value={notify[kind] === 'on'} trackColor={{ true: colors.primary }}
            onValueChange={(on) => toggle(kind, on)} />
        </View>)}
      {Object.values(notify).includes('denied') && <Notice tone="red"><Txt>{t('reminderDenied')}</Txt></Notice>}
    </Card>
    </>}
    {section === 'language' && <>
    <Card>
      <Txt variant="heading">{t('language')}</Txt>
      <LanguagePicker variant="field" />
      <SpeakingLanguageChoice />
    </Card>
    <VoiceChoice language={language} />
    </>}
    {section === 'money' && <>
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
    <MinWageSetting />
    <Button label={t('team')} icon={Users} variant="secondary" onPress={() => router.push('/team')} />
    </>}
    {section === 'help' && <>
    <Card>
      <Txt variant="heading">{t('contactTitle')}</Txt>
      <Txt variant="small">{t('contactNote')}</Txt>
      <Button label={GRIEVANCE_CONTACT} icon={Mail} variant="secondary"
        onPress={() => void Linking.openURL('mailto:' + GRIEVANCE_CONTACT + '?subject=MehnatMoney').catch(() => undefined)} />
    </Card>
    <Button label={t('featureGuide')} icon={BookOpenText} variant="secondary" onPress={() => router.push('/guide')} />
    <Button label={t('schemes')} icon={Landmark} variant="secondary" onPress={() => router.push('/schemes')} />
    <Button label={t('rightsTitle')} icon={Scale} variant="secondary" onPress={() => router.push('/rights')} />
    <InviteCard />
    {connected && !hasSample && <Card>
      <Txt variant="heading">{t('addSample')}</Txt>
      <Txt variant="small">{t('sampleNote')}</Txt>
      <Button label={t(busy ? 'connecting' : 'addSample')} icon={UserPlus} variant="quick" disabled={busy} onPress={() => void seed()} />
    </Card>}
    </>}
  </Screen>;
}
