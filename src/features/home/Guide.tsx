import { useState } from 'react';
import { CircleCheck, Mic, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { t } from '@/locales/i18n';

const storageKey = 'mehnatmoney.guideDone';
const steps = [
  { icon: UserPlus, title: 'guide1Title', text: 'guide1Text' },
  { icon: Mic, title: 'guide2Title', text: 'guide2Text' },
  { icon: CircleCheck, title: 'guide3Title', text: 'guide3Text' },
] as const;

export function guideDone() {
  try {
    return localStorage.getItem(storageKey) === '1';
  } catch {
    return false;
  }
}

export function resetGuide() {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // Storage blocked: the guide simply shows again.
  }
}

/** A three-step first-run guide on Home. It never blocks the screen and can be skipped. */
export function Guide() {
  const [open, setOpen] = useState(() => !guideDone());
  const [step, setStep] = useState(0);
  if (!open) return null;

  function finish() {
    try {
      localStorage.setItem(storageKey, '1');
    } catch {
      // Private browsing: hide it for this visit only.
    }
    setOpen(false);
  }

  const { icon: Icon, title, text } = steps[step];
  const last = step === steps.length - 1;
  return <Card className="border-primary/40 bg-accent" aria-labelledby="guide-heading" role="region">
    <p className="m-0 text-sm font-bold text-primary">{t('guideTitle')} · {t('guideStep', { step: step + 1 })}</p>
    <div className="flex items-start gap-4">
      <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
        <Icon className="size-7" />
      </span>
      <div className="flex flex-col gap-1">
        <CardTitle id="guide-heading">{t(title)}</CardTitle>
        <p className="m-0">{t(text)}</p>
      </div>
    </div>
    <div className="flex items-center gap-2" aria-hidden="true">
      {steps.map((_, index) => <span key={index} className={`h-2 flex-1 rounded-full ${index <= step ? 'bg-primary' : 'bg-border'}`} />)}
    </div>
    <div className="flex flex-wrap gap-3">
      <Button size="lg" onClick={() => last ? finish() : setStep(step + 1)}>{t(last ? 'guideDone' : 'guideNext')}</Button>
      {!last && <Button size="lg" variant="ghost" onClick={finish}>{t('guideSkip')}</Button>}
    </div>
  </Card>;
}
