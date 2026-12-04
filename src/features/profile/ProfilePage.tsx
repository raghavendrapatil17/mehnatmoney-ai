import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Check, Phone, User, Volume2 } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { SayButton } from '@/components/SayButton';
import { jobIcons } from '@/lib/choiceIcons';
import { Logo } from '@/components/Logo';
import type { Flash } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cleanPhone, emptyProfile, occupations, typedPhone, validName, type VoicePreference } from '@core/demoLedger';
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
  const digits = typedPhone(phone);
  const badStart = digits.length > 0 && !/^[6-9]/.test(digits);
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
    const mobile = cleanPhone(digits);
    if (!validName(name) || !mobile) return setInvalid(true);
    setInvalid(false);
    const saved = await saveProfile({ ...current, name: name.trim().slice(0, 80), phone: mobile, occupation, voice });
    if (!saved) return;
    setVoicePreference(voice);
    if (!setup) navigate('/settings', { state: { notice: 'profileSaved' } satisfies Flash });
  }

  return <section aria-labelledby="profile-title" className="flex flex-col gap-5">
    {setup && <div className="flex items-center gap-4 rounded-2xl border border-t-4 border-t-brand bg-card p-5 shadow-sm">
      <Logo size={56} />
      <div className="min-w-0">
        <h1 id="profile-title" className="m-0 text-[26px] leading-tight font-bold">{t('profileTitle')}</h1>
        <p className="m-0 text-muted-foreground">{t('profileIntro')}</p>
      </div>
    </div>}
    {!setup && <h1 id="profile-title" className="m-0 text-2xl font-bold">{t('editProfile')}</h1>}

    <form className="flex flex-col gap-5" onSubmit={(event) => void submit(event)} noValidate>
      <Label><span className="flex items-center gap-2"><User aria-hidden="true" className="size-5 text-primary" />{t('yourName')}</span>
        <Input required maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
      </Label>
      <SayButton language={language} onText={setName} className="-mt-3" />
      <Label><span className="flex items-center gap-2"><Phone aria-hidden="true" className="size-5 text-primary" />{t('phoneNumber')}</span>
        <span className="flex items-stretch gap-2">
          <span aria-hidden="true" className="grid min-w-16 place-items-center rounded-lg border-2 border-input bg-muted px-3 text-lg font-bold">+91</span>
          <Input required type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}"
            placeholder={t('phonePlaceholder')} aria-invalid={badStart || undefined} className="tabular tracking-wide"
            value={digits} onChange={(event) => setPhone(typedPhone(event.target.value))} />
        </span>
        <span className={cn('text-sm font-normal', badStart ? 'font-semibold text-destructive' : 'text-muted-foreground')}>
          {badStart ? t('phoneStart') : digits.length && digits.length < 10 ? t('phoneDigits', { count: digits.length }) : t('phoneHint')}
        </span>
      </Label>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-lg font-semibold">{t('workType')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {occupations.map((job) => { const Icon = jobIcons[job]; return <button key={job} type="button" aria-pressed={occupation === job}
            onClick={() => setOccupation(occupation === job ? '' : job)}
            className={cn('flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 py-2 text-center text-base font-semibold leading-tight transition [overflow-wrap:anywhere]',
              occupation === job ? 'border-primary bg-secondary text-primary' : 'border-input bg-card')}>
            <Icon aria-hidden="true" className="size-6" />
            {t('job_' + job)}
          </button>; })}
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-lg font-semibold">{t('voiceChoice')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['female', 'male'] as const).map((choice) => <button key={choice} type="button" aria-pressed={voice === choice}
            onClick={() => hear(choice)}
            className={cn('flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-2 py-3 font-bold transition',
              voice === choice ? 'border-primary bg-secondary text-primary' : 'border-input bg-card')}>
            <span aria-hidden="true" className={cn('mb-1 grid size-12 place-items-center rounded-full text-[26px]',
              choice === 'female' ? 'bg-[#F9E0EC]' : 'bg-[#DDF0F8]')}>{choice === 'female' ? '👩' : '👨'}</span>
            <span className="flex items-center gap-1.5">{voice === choice && <Check aria-hidden="true" className="size-4" />}
              {t(choice === 'female' ? 'voiceFemale' : 'voiceMale')}</span>
            <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
              <Volume2 aria-hidden="true" className="size-3.5" />{t('testVoice')}</span>
          </button>)}
        </div>
      </fieldset>

      {invalid && <Alert variant="destructive">{!validName(name) ? t('nameInvalid') : t('profileInvalid')}</Alert>}
      <Button type="submit" size="lg" disabled={busy}><Check strokeWidth={2.6} />{t(setup ? 'saveProfile' : 'saveChanges')}</Button>
      {setup && <Button type="button" variant="ghost" className="text-primary" onClick={skipProfile}>{t('skipForNow')}</Button>}
    </form>
  </section>;
}
