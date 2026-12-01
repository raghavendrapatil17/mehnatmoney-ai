// Item 11: a few yes/no questions → which schemes may fit. Answers stay on the phone; nothing is sent.
import { useState } from 'react';
import { View } from 'react-native';
import { schemeMatches } from '@core/advice.ts';
import { t } from '@core/i18n.ts';
import { Button, Card, Chip, Choice, Field, Txt } from '@/components/ui';

const questions = [['construction90', 'askConstruction'], ['income15k', 'askIncome'], ['epfoEsic', 'askEpfo'], ['taxPayer', 'askTax']] as const;
type Key = (typeof questions)[number][0];

export function SchemeCheck() {
  const [age, setAge] = useState('');
  const [answers, setAnswers] = useState<Partial<Record<Key, 'yes' | 'no'>>>({});
  const [result, setResult] = useState<ReturnType<typeof schemeMatches> | null>(null);
  const years = Number(age);
  const ready = /^\d{1,3}$/.test(age) && years >= 14 && years <= 100 && questions.every(([key]) => answers[key]);
  const options = [{ value: 'yes' as const, label: t('yes') }, { value: 'no' as const, label: t('no') }];
  return <Card>
    <Txt variant="heading" accessibilityRole="header">{t('schemeCheck')}</Txt>
    <Field label={t('askAge')} keyboardType="number-pad" maxLength={3} value={age}
      onChangeText={(text) => { setAge(text.replace(/\D/g, '')); setResult(null); }} />
    {questions.map(([key, label]) => <Choice key={key} label={t(label)} options={options} value={answers[key] ?? ''}
      onChange={(value) => { setAnswers((current) => ({ ...current, [key]: value })); setResult(null); }} />)}
    <Button label={t('checkSchemes')} disabled={!ready} onPress={() => setResult(schemeMatches({
      age: years, construction90: answers.construction90 === 'yes', income15k: answers.income15k === 'yes',
      epfoEsic: answers.epfoEsic === 'yes', taxPayer: answers.taxPayer === 'yes',
    }))} />
    {result?.map((match) => <View key={match.key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Txt variant="bodyStrong" style={{ flex: 1 }}>{t(`scheme_${match.key}_name`)}</Txt>
      <Chip tone={match.status === 'likely' ? 'settled' : 'marigold'} label={t(match.status === 'likely' ? 'schemeLikely' : 'schemeCheckOffice')} />
    </View>)}
  </Card>;
}
