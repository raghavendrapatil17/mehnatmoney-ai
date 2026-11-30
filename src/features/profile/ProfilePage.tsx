import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Check, Phone, User, Volume2 } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Logo } from '@/components/Logo';
import type { Flash } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cleanPhone, emptyProfile, occupations, type VoicePreference } from '@core/demoLedger';
import { setVoicePreference, speak } from '@/lib/speech';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

/** Creating the worker's account (name, mobile, work, reply voice), and editing it later from Settings. */
export function ProfilePage({ setup = false }: { setup?: boolean }) {
  const { data, busy, saveProfile, skipProfile } = useDiary();
  const { language } = useLanguage();
  const navigate = useNavigate();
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const mobile = cleanPhone(phone);
    if (!name.trim() || !mobile) return setInvalid(true);
    setInvalid(false);
    const saved = await saveProfile({ ...current, name: name.trim().slice(0, 80), phone: mobile, occupation, voice });
    if (!saved) return;
    setVoicePreference(voice);
    if (!setup) navigate('/settings', { state: { notice: 'profileSaved' } satisfies Flash });
  }

  return <section aria-labelledby="profile-title" className="flex flex-col gap-5">
    {setup && <div className="flex flex-col items-start gap-3 rounded-2xl bg-primary p-5 text-white">
      <Logo size={52} className="rounded-xl" />
      <h1 id="profile-title" className="m-0 text-[28px] leading-tight font-bold">{t('profileTitle')}</h1>
      <p className="m-0 text-on-primary-soft">{t('profileIntro')}</p>
    </div>}
    {!setup && <h1 id="profile-title" className="m-0 text-2xl font-bold">{t('editProfile')}</h1>}

    <form className="flex flex-col gap-5" onSubmit={(event) => void submit(event)} noValidate>
      <Label><span className="flex items-center gap-2"><User aria-hidden="true" className="size-5 text-primary" />{t('yourName')}</span>
        <Input required maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
      </Label>
      <Label><span className="flex items-center gap-2"><Phone aria-hidden="true" className="size-5 text-primary" />{t('phoneNumber')}</span>
        <Input required type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={16} placeholder="98765 43210"
          value={phone} onChange={(event) => setPhone(event.target.value)} />
        <span className="text-sm font-normal text-muted-foreground">{t('phoneHint')}</span>
      </Label>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-lg font-semibold">{t('workType')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {occupations.map((job) => <button key={job} type="button" aria-pressed={occupation === job}
            onClick={() => setOccupation(occupation === job ? '' : job)}
            className={cn('min-h-13 rounded-xl border-2 px-3 text-base font-semibold transition',
              occupation === job ? 'border-primary bg-secondary text-primary' : 'border-input bg-card')}>
            {t('job_' + job)}
          </button>)}
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-lg font-semibold">{t('voiceChoice')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['female', 'male'] as const).map((choice) => <button key={choice} type="button" aria-pressed={voice === choice}
            onClick={() => hear(choice)}
            className={cn('flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-2 font-bold transition',
              voice === choice ? 'border-primary bg-secondary text-primary' : 'border-input bg-card')}>
            <span className="flex items-center gap-1.5">{voice === choice && <Check aria-hidden="true" className="size-4" />}
              {t(choice === 'female' ? 'voiceFemale' : 'voiceMale')}</span>
            <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
              <Volume2 aria-hidden="true" className="size-3.5" />{t('testVoice')}</span>
          </button>)}
        </div>
      </fieldset>

      {invalid && <Alert variant="destructive">{t('profileInvalid')}</Alert>}
      <Button type="submit" size="lg" disabled={busy}><Check strokeWidth={2.6} />{t(setup ? 'saveProfile' : 'saveChanges')}</Button>
      {setup && <Button type="button" variant="ghost" className="text-primary" onClick={skipProfile}>{t('skipForNow')}</Button>}
    </form>
  </section>;
}
