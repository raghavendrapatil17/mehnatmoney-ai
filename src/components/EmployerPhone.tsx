import { useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cleanPhone, type Employer } from '@core/demoLedger';
import { whatsappLink } from '@core/share';
import { t } from '@/locales/i18n';

/** Item 7: the employer's mobile number (optional), with one-tap Call and WhatsApp. */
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

  if (editing || !employer.phone) return <form className="flex flex-col gap-2 rounded-2xl border bg-card p-4" noValidate
    onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <Label>{t('employerPhone')}<Input inputMode="tel" autoComplete="off" placeholder={t('phonePlaceholder')} value={value}
      onChange={(event) => setValue(event.target.value)} className="tabular text-lg" /></Label>
    {invalid && <Alert variant="destructive">{t('phoneStart')}</Alert>}
    <Button type="submit" variant="outline" disabled={busy || (!value.trim() && !employer.phone)}>{t('saveChanges')}</Button>
  </form>;

  return <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
    <Button asChild variant="outline"><a href={'tel:+91' + employer.phone}><Phone />{t('callEmployer')}</a></Button>
    <Button asChild variant="whatsapp"><a href={whatsappLink('', employer.phone)} target="_blank" rel="noreferrer"><MessageCircle />{t('whatsappEmployer')}</a></Button>
    <Button variant="ghost" onClick={() => setEditing(true)} aria-label={t('employerPhone')}>{t('change')}</Button>
  </div>;
}
