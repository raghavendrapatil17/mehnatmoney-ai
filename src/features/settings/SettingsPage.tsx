import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { Mail } from 'lucide-react';
import { GRIEVANCE_CONTACT } from '@core/privacy';
import { Bell, BookOpen, ChevronLeft, ChevronRight, DatabaseBackup, Landmark, Languages, LifeBuoy, Pencil, PiggyBank, Scale, ShieldCheck, Trash2, UserPlus, UserRound, Users } from 'lucide-react';
import { Avatar } from '@/components/diary';
import { useSnackbar } from '@/components/Snackbar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parsePaise } from '@core/demoLedger';
import { formatMoney, paiseToInput } from '@core/format';
import { useLanguage } from '@/app/language';
import { useDiary } from '@/app/diary';
import { LanguageSwitch } from '@/app/LanguageSwitch';
import { ConfirmActions, type Flash } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { todayInKolkata } from '@core/demoLedger';
import { supabase } from '@/lib/supabaseDiary';
import { t } from '@/locales/i18n';
import { diaryMonth } from '../../../supabase/functions/_shared/diaryDates';
import { resetGuide } from '@/features/home/Guide';
import { SpeakingLanguageChoice } from '@/components/SpeakingLanguage';
import { RecoveryEnter, RecoveryMake } from '@/components/Recovery';
import { MinWageSetting } from '@/components/MinWage';
import { UsageSwitch } from '@/components/UsageSwitch';
import { FamilyLinkCard } from '@/components/FamilyLink';
import { InviteCard } from '@/components/Invite';

/** PRD screen 7: language and delete my data (R12). */
const groups = [
  { id: 'account', icon: UserRound, title: 'setAccount', note: 'setAccountNote' },
  { id: 'privacy', icon: ShieldCheck, title: 'setPrivacy', note: 'setPrivacyNote' },
  { id: 'notifications', icon: Bell, title: 'setNotify', note: 'setNotifyNote' },
  { id: 'language', icon: Languages, title: 'setLanguage', note: 'setLanguageNote' },
  { id: 'money', icon: PiggyBank, title: 'setMoney', note: 'setMoneyNote' },
  { id: 'help', icon: LifeBuoy, title: 'setHelp', note: 'setHelpNote' },
] as const;

export function SettingsPage() {
  const { section } = useParams();
  const { mode, data, busy, leave, addSample, clearDemo, deleteEverything, saveProfile } = useDiary();
  const { language } = useLanguage();
  const snackbar = useSnackbar();
  const profile = data?.profile;
  const [goal, setGoal] = useState(profile?.goal ? paiseToInput(profile.goal) : '');
  const [goalError, setGoalError] = useState(false);
  useEffect(() => {
    if (window.location.hash === '#goal') document.getElementById('goal')?.scrollIntoView();
  }, []);

  async function storeGoal(value: string) {
    const paise = value.trim() ? parsePaise(value) : 0;
    if (paise === null || !profile) return setGoalError(true);
    setGoalError(false);
    if (await saveProfile({ ...profile, goal: paise })) {
      setGoal(paise ? paiseToInput(paise) : '');
      snackbar.show(t('goalSaved'));
    }
  }
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const sampleName = t('sampleEmployerName');
  const hasSample = data?.employers.some((employer) => employer.name === sampleName) ?? false;

  async function erase() {
    if (mode === 'connected') {
      if (await deleteEverything()) navigate('/', { replace: true, state: { notice: 'accountDeleted' } satisfies Flash });
      return;
    }
    if (await clearDemo()) {
      setConfirming(false);
      navigate('/settings', { replace: true, state: { notice: 'deleted' } satisfies Flash });
    }
  }

  async function seed() {
    if (await addSample(sampleName, diaryMonth('last_month', todayInKolkata()))) {
      navigate('/compare', { state: { notice: 'sampleAdded' } satisfies Flash });
    }
  }

  // Settings as a short list of groups (like WhatsApp); each group opens its own page.
  if (!section) return <>
    <h1 className="m-0 text-2xl font-bold">{t('settings')}</h1>
    {profile && <Link to="/profile" className="flex items-center gap-3 rounded-2xl border bg-card p-4 text-foreground no-underline shadow-sm">
      <Avatar name={profile.name || '?'} size={52} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-xl font-bold">{profile.name || t('profile')}</span>
        <span className="tabular text-sm text-muted-foreground">{[profile.phone && '+91 ' + profile.phone.slice(0, 5) + ' ' + profile.phone.slice(5), profile.occupation && t('job_' + profile.occupation),
          t(profile.voice === 'male' ? 'voiceMale' : 'voiceFemale')].filter(Boolean).join(' · ')}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" />
    </Link>}
    <nav aria-label={t('settings')} className="flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm">
      {groups.map(({ id, icon: Icon, title, note }) => <Link key={id} to={'/settings/' + id}
        className="flex min-h-16 items-center gap-3 border-b px-4 py-3 text-foreground no-underline last:border-b-0">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" /></span>
        <span className="flex min-w-0 flex-1 flex-col"><span className="font-bold">{t(title)}</span>
          <span className="text-sm text-muted-foreground">{t(note)}</span></span>
        <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" />
      </Link>)}
    </nav>
  </>;

  const group = groups.find((item) => item.id === section);
  return <>
    <div className="flex items-center gap-2">
      <Link to="/settings" aria-label={t('goBack')} className="grid size-11 place-items-center rounded-full text-foreground"><ChevronLeft className="size-6" /></Link>
      <h1 className="m-0 text-2xl font-bold">{group ? t(group.title) : t('settings')}</h1>
    </div>
    {section === 'account' && <>
    {profile && <Card>
      <div className="flex items-center gap-3">
        <Avatar name={profile.name || '?'} size={52} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-xl font-bold">{profile.name || t('profile')}</span>
          <span className="tabular text-sm text-muted-foreground">
            {[profile.phone && '+91 ' + profile.phone.slice(0, 5) + ' ' + profile.phone.slice(5),
              profile.occupation && t('job_' + profile.occupation), t(profile.voice === 'male' ? 'voiceMale' : 'voiceFemale')]
              .filter(Boolean).join(' · ')}
          </span>
        </div>
      </div>
      <Button asChild variant="outline"><Link to="/profile"><Pencil />{t(profile.name ? 'editProfile' : 'profileTitle')}</Link></Button>
    </Card>}
    <RecoveryMake />
    {supabase && <RecoveryEnter warning={mode === 'connected'} />}
    <Button asChild variant="outline"><Link to="/backup"><DatabaseBackup />{t('backup')}</Link></Button>
    {supabase && <FamilyLinkCard />}
    <Card>
      <p className="m-0 flex gap-2.5"><ShieldCheck aria-hidden="true" className="size-6 shrink-0 text-primary" />
        <span>{t(mode === 'connected' ? 'connectedNotice' : 'privacy')}</span></p>
      {mode === 'demo' && supabase && <Button onClick={leave}>{t('connectDiary')}</Button>}
    </Card>
    </>}
    {section === 'privacy' && <>
    <UsageSwitch />
    <Button asChild variant="outline"><Link to="/privacy"><ShieldCheck />{t('privacyTitle')}</Link></Button>
    <Card className="border-destructive/30 bg-destructive-soft">
      <CardTitle>{t(mode === 'connected' ? 'deleteAccount' : 'clear')}</CardTitle>
      {!confirming ? <Button variant="destructive" disabled={busy} onClick={() => setConfirming(true)}>
        <Trash2 />{t(mode === 'connected' ? 'deleteAccount' : 'clear')}
      </Button> : <>
        <Alert variant="destructive">{t(mode === 'connected' ? 'confirmDeleteAccount' : 'confirmClear')}</Alert>
        <ConfirmActions busy={busy} destructive confirmLabel={t(mode === 'connected' ? 'deleteAccount' : 'clear')}
          onConfirm={() => void erase()} onCancel={() => setConfirming(false)} />
      </>}
    </Card>
    </>}
    {section === 'notifications' && <>
    <Card>
      <p className="m-0 flex gap-2.5"><Bell aria-hidden="true" className="size-6 shrink-0 text-primary" />
        <span><strong>{t('reminder')}</strong><br />{t('reminderWeb')}</span></p>
    </Card>
    </>}
    {section === 'language' && <>
    <Card>
      <div className="flex flex-col gap-2"><span className="text-lg font-bold">{t('language')}</span><LanguageSwitch /></div>
      <SpeakingLanguageChoice />
    </Card>
    </>}
    {section === 'money' && <>
    {profile && <Card id="goal" className="scroll-mt-4">
      <CardTitle className="flex items-center gap-2"><PiggyBank aria-hidden="true" className="size-6 text-on-marigold-soft" />{t('savingsGoal')}</CardTitle>
      <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); void storeGoal(goal); }}>
        <Label>{t('goalAmount')}
          <Input inputMode="decimal" className="tabular" placeholder="2000" value={goal} onChange={(event) => setGoal(event.target.value)} />
        </Label>
        <p className="m-0 text-sm text-muted-foreground">{t('goalHint')}</p>
        {goalError && <Alert variant="destructive">{t('invalid')}</Alert>}
        <div className="grid grid-cols-[2fr_1fr] gap-2">
          <Button type="submit" disabled={busy}>{t('setGoal')}</Button>
          {profile.goal > 0 && <Button type="button" variant="outline" disabled={busy} onClick={() => void storeGoal('')}>{t('removeGoal')}</Button>}
        </div>
        {profile.goal > 0 && <p className="tabular m-0 font-semibold">{t('savingsGoal')}: {formatMoney(profile.goal, language)}</p>}
      </form>
    </Card>}
    <MinWageSetting />
    <Button asChild variant="outline"><Link to="/team"><Users />{t('team')}</Link></Button>
    </>}
    {section === 'help' && <>
    <Card>
      <CardTitle>{t('contactTitle')}</CardTitle>
      <p className="m-0 text-muted-foreground">{t('contactNote')}</p>
      <Button asChild variant="outline"><a href={'mailto:' + GRIEVANCE_CONTACT + '?subject=MehnatMoney'}><Mail />{GRIEVANCE_CONTACT}</a></Button>
    </Card>
    <Button asChild variant="outline"><Link to="/guide"><BookOpen />{t('featureGuide')}</Link></Button>
    <Button variant="outline" onClick={() => { resetGuide(); navigate('/'); }}><BookOpen />{t('showGuide')}</Button>
    <Button asChild variant="outline"><Link to="/schemes"><Landmark />{t('schemes')}</Link></Button>
    <Button asChild variant="outline"><Link to="/rights"><Scale />{t('rightsTitle')}</Link></Button>
    <InviteCard />
    {mode === 'connected' && !hasSample && <Card>
      <CardTitle>{t('addSample')}</CardTitle>
      <p className="m-0">{t('sampleNote')}</p>
      <Button variant="outline" disabled={busy} onClick={() => void seed()}>
        <UserPlus />{t(busy ? 'connecting' : 'addSample')}
      </Button>
    </Card>}
    </>}
  </>;
}
