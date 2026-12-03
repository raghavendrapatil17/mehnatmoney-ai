// Item 7: the employer's mobile number (optional), with one-tap Call and WhatsApp.
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { MessageCircle, Phone } from 'lucide-react-native';
import { cleanPhone, parsePaise, type Employer } from '@core/demoLedger.ts';
import { formatMoney, type Language } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { whatsappLink } from '@core/share.ts';
import { Button, Card, Field, Notice, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';

export function EmployerPhone({ employer }: { employer: Employer }) {
  const { busy, savePhone } = useDiary();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(employer.phone ?? '');
  const [invalid, setInvalid] = useState(false);

  async function save() {
    const phone = value.trim() ? cleanPhone(value) : null;
    if (value.trim() && !phone) return setInvalid(true);
    setInvalid(false);
    if (await savePhone(employer.id, phone)) setEditing(false);
  }

  if (editing || !employer.phone) return <Card>
    <Field label={t('employerPhone')} keyboardType="phone-pad" placeholder={t('phonePlaceholder')} value={value} onChangeText={setValue} maxLength={14} />
    {invalid && <Notice tone="red"><Txt>{t('phoneStart')}</Txt></Notice>}
    <Button label={t('saveChanges')} variant="secondary" disabled={busy || (!value.trim() && !employer.phone)} onPress={() => void save()} />
  </Card>;

  return <View style={{ flexDirection: 'row', gap: 8 }}>
    <Button stacked variant="secondary" icon={Phone} label={t('callEmployer')} style={{ flex: 1 }}
      onPress={() => void Linking.openURL('tel:+91' + employer.phone)} />
    <Button stacked variant="whatsapp" icon={MessageCircle} label={t('whatsappEmployer')} style={{ flex: 1 }}
      onPress={() => void Linking.openURL(whatsappLink('', employer.phone))} />
    <Button stacked variant="ghost" label={t('change')} style={{ flex: 1 }} onPress={() => setEditing(true)} />
  </View>;
}

/** Item 5: a new daily rate from today. Earlier days keep the rate saved with them. */
export function EmployerRate({ employer, language }: { employer: Employer; language: Language }) {
  const { busy, saveRate } = useDiary();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  if (!open) return <View style={{ gap: 4 }}>
    <Button variant="secondary" label={t('changeRate') + (employer.rate ? ' · ' + formatMoney(employer.rate, language) : '')}
      onPress={() => { setOpen(true); setNote(null); }} />
    {note && <Notice tone="settled"><Txt>{note}</Txt></Notice>}
  </View>;
  return <Card>
    <Field label={t('newRate')} keyboardType="decimal-pad" value={value} onChangeText={setValue} />
    {invalid && <Notice tone="red"><Txt>{t('invalid')}</Txt></Notice>}
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setOpen(false)} />
      <Button label={t('saveChanges')} style={{ flex: 1 }} disabled={busy} onPress={() => {
        const paise = parsePaise(value);
        if (!paise || paise > 1_000_000_000) return setInvalid(true);
        setInvalid(false);
        void saveRate(employer.id, paise).then((saved) => {
          if (!saved) return;
          setOpen(false);
          setValue('');
          setNote(t('rateChanged'));
        });
      }} />
    </View>
  </Card>;
}
