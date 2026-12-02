// Item 3: minimum wage — the worker's own figure from their state notice, and a warning when a rate is below it
// (or below the national floor wage of ₹178 a day).
import { useState } from 'react';
import { View } from 'react-native';
import { Scale } from 'lucide-react-native';
import { parsePaise } from '@core/demoLedger.ts';
import { formatMoney, paiseToInput, type Language } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { minWageWarning } from '@core/wages.ts';
import { useSnackbar } from '@/components/snackbar';
import { Button, Card, Field, Notice, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { colors } from '@/theme';

export function MinWageNote({ rate, minimum, language }: { rate: number; minimum?: number; language: Language }) {
  const warning = minWageWarning(rate, minimum);
  if (!warning) return null;
  return <Notice tone="red" icon={Scale}>
    <Txt variant="bodyStrong" style={{ color: colors.dangerInk }}>
      {t(warning.kind === 'below' ? 'minWageBelow' : 'minWageFloor', { rate: formatMoney(rate, language), min: formatMoney(warning.minimum, language) })}
    </Txt>
  </Notice>;
}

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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Scale color={colors.primary} size={22} /><Txt variant="heading">{t('minWageTitle')}</Txt>
    </View>
    <Txt variant="small">{t('minWageNote')}</Txt>
    <Field label={t('minWageInput')} keyboardType="decimal-pad" value={value} onChangeText={setValue} />
    {invalid && <Notice tone="red"><Txt>{t('invalid')}</Txt></Notice>}
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button label={t('minWageSave')} style={{ flex: 2 }} disabled={busy} onPress={() => void store(value)} />
      {Boolean(profile.minWage) && <Button label={t('removeThis')} variant="secondary" style={{ flex: 1 }} disabled={busy} onPress={() => void store('')} />}
    </View>
  </Card>;
}
