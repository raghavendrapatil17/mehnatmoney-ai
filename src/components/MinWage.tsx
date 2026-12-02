import { useState } from 'react';
import { Scale } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useSnackbar } from '@/components/Snackbar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parsePaise } from '@core/demoLedger';
import { formatMoney, paiseToInput, type Language } from '@core/format';
import { minWageWarning } from '@core/wages';
import { t } from '@/locales/i18n';

/** Item 3: a warning when a day's rate is below the worker's minimum wage, or below the national floor wage. */
export function MinWageNote({ rate, minimum, language }: { rate: number; minimum?: number; language: Language }) {
  const warning = minWageWarning(rate, minimum);
  if (!warning) return null;
  return <p role="alert" className="m-0 flex gap-2 rounded-xl border border-destructive/25 bg-destructive-soft p-3 font-semibold text-destructive-ink">
    <Scale aria-hidden="true" className="size-5 shrink-0" />
    {t(warning.kind === 'below' ? 'minWageBelow' : 'minWageFloor', { rate: formatMoney(rate, language), min: formatMoney(warning.minimum, language) })}
  </p>;
}

/** Settings: the minimum daily wage the worker read in their state's labour notice. */
export function MinWageSetting() {
  const { data, busy, saveProfile } = useDiary();
  const snackbar = useSnackbar();
  const profile = data?.profile;
  const [value, setValue] = useState(profile?.minWage ? paiseToInput(profile.minWage) : '');
  const [invalid, setInvalid] = useState(false);
  if (!profile) return null;

  async function store(next: string) {
    const paise = next.trim() ? parsePaise(next) : 0;
    if (paise === null || !profile) return setInvalid(true);
    setInvalid(false);
    if (await saveProfile({ ...profile, minWage: paise })) {
      setValue(paise ? paiseToInput(paise) : '');
      snackbar.show(t('minWageSave') + ' ✓');
    }
  }

  return <Card>
    <span className="flex items-center gap-2 text-lg font-bold"><Scale aria-hidden="true" className="size-5 text-primary" />{t('minWageTitle')}</span>
    <p className="m-0 text-sm text-muted-foreground">{t('minWageNote')}</p>
    <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); void store(value); }}>
      <Label>{t('minWageInput')}<Input inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} className="tabular text-lg" /></Label>
      {invalid && <Alert variant="destructive">{t('invalid')}</Alert>}
      <div className="grid grid-cols-[2fr_1fr] gap-2">
        <Button type="submit" disabled={busy}>{t('minWageSave')}</Button>
        {Boolean(profile.minWage) && <Button type="button" variant="outline" disabled={busy} onClick={() => void store('')}>{t('removeThis')}</Button>}
      </div>
    </form>
  </Card>;
}
