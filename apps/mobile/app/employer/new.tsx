import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, PencilLine } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { parsePaise, type Employer } from '@core/demoLedger.ts';
import { formatMoney } from '@core/format.ts';
import { AmountRow, Avatar, Button, Card, Choice, Field, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { wagePeriods, type WagePeriod } from '@core/wages.ts';
import { looksLikeId } from '@core/privacy.ts';
import { newId } from '@/lib/supabase';
import { SayButton } from '@/components/say-button';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

/** R3: a name, an optional daily rate and an optional old balance; reviewed before it is saved. */
export default function NewEmployer() {
  const { name: spoken } = useLocalSearchParams<{ name?: string }>();
  const { data, busy, mode, saveEmployer, setFlash } = useDiary();
  const { language } = useLanguage();
  const [name, setName] = useState(spoken ?? '');
  const [rate, setRate] = useState('');
  const [opening, setOpening] = useState('');
  const [period, setPeriod] = useState<WagePeriod>('day');
  const [draft, setDraft] = useState<Employer | null>(null);
  const [error, setError] = useState<'invalid' | 'employerExists' | 'idNotAllowed' | null>(null);
  const money = (paise: number) => formatMoney(paise, language);

  function review() {
    const clean = name.trim();
    const daily = parsePaise(rate || '0');
    const old = parsePaise(opening || '0');
    if (!clean || daily === null || old === null) return setError('invalid');
    if (looksLikeId(clean)) return setError('idNotAllowed');
    if (data?.employers.some((employer) => !employer.archived && employer.name.toLowerCase() === clean.toLowerCase())) {
      return setError('employerExists');
    }
    setError(null);
    setDraft({ id: newId(), name: clean, rate: daily, opening: old, period });
  }

  async function confirm() {
    if (!draft || !await saveEmployer(draft)) return;
    setFlash({ notice: mode === 'connected' ? 'stored' : 'saved' });
    router.replace(`/employer/${draft.id}`);
  }

  if (draft) return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('reviewEmployer')} onBack={() => setDraft(null)} />
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={draft.name} size={52} />
        <Txt variant="title">{draft.name}</Txt>
      </View>
      <View style={{ backgroundColor: colors.ground, borderRadius: 18, paddingHorizontal: 16 }}>
        <AmountRow label={t('rate')} value={draft.rate ? money(draft.rate) : '—'} />
        <AmountRow last label={t('opening')} value={money(draft.opening)} />
      </View>
    </Card>
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button label={t('edit')} icon={PencilLine} variant="secondary" style={{ flex: 1 }} onPress={() => setDraft(null)} />
      <Button label={t('confirm')} icon={Check} style={{ flex: 2 }} disabled={busy} onPress={() => void confirm()} />
    </View>
  </Screen>;

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('addEmployer')} onBack={() => router.back()} />
    <Field label={t('name')} value={name} onChangeText={setName} maxLength={80} autoFocus={!spoken} />
    <SayButton language={language} onText={setName} />
    <Field label={t('rate')} value={rate} onChangeText={setRate} keyboardType="decimal-pad" placeholder={t('optional')} />
    <Field label={t('opening')} value={opening} onChangeText={setOpening} keyboardType="decimal-pad" placeholder={t('optional')} />
    <Choice label={t('wagePeriod')} value={period} columns={3} onChange={setPeriod}
      options={wagePeriods.map((value) => ({ value, label: t('period_' + value) }))} />
    {error && <Notice tone="red"><Txt style={{ color: colors.dangerInk }}>{t(error)}</Txt></Notice>}
    <Button label={t('review')} onPress={review} />
  </Screen>;
}
