import { useState, type ReactNode } from 'react';
import { Volume2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import type { Employer } from '@/lib/demoLedger';
import type { Language } from '@/lib/format';
import { speak } from '@/lib/speech';
import { t } from '@/locales/i18n';

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="m-0 grid grid-cols-2 gap-2 sm:gap-3">
    {items.map(([label, value]) => <div key={label} className="rounded-lg bg-muted px-4 py-3">
      <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
      <dd className="m-0 text-xl font-bold break-words sm:text-2xl">{value}</dd>
    </div>)}
  </dl>;
}

export function EmployerPicker({ employers, value, onChange }: {
  employers: Employer[]; value: string; onChange: (id: string) => void;
}) {
  return <Label>{t('employer')}
    <NativeSelect required value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{t('noEmployer')}</option>
      {employers.map((employer) => <option key={employer.id} value={employer.id}>{employer.name}</option>)}
    </NativeSelect>
  </Label>;
}

/** A fixed-template reply, always shown as text, with a button to hear it. */
export function ReplyBox({ text, language }: { text: string; language: Language }) {
  const [missing, setMissing] = useState(false);
  return <Alert>
    <p className="m-0 text-lg font-semibold">{text}</p>
    <Button variant="outline" size="sm" className="self-start" onClick={() => setMissing(!speak(text, language))}>
      <Volume2 />{t('read')}
    </Button>
    {missing && <p className="m-0">{t('noVoice')}</p>}
  </Alert>;
}

export function ConfirmActions({ onConfirm, onEdit, onCancel, busy, confirmLabel, destructive }: {
  onConfirm: () => void; onEdit?: () => void; onCancel?: () => void; busy: boolean; confirmLabel?: string; destructive?: boolean;
}) {
  return <div className="flex flex-wrap gap-3">
    <Button size="lg" variant={destructive ? 'destructive' : 'default'} disabled={busy} onClick={onConfirm}>{confirmLabel ?? t('confirm')}</Button>
    {onEdit && <Button size="lg" variant="outline" disabled={busy} onClick={onEdit}>{t('edit')}</Button>}
    {onCancel && <Button size="lg" variant="outline" disabled={busy} onClick={onCancel}>{t('cancel')}</Button>}
  </div>;
}

/** One-off messages carried in navigation state, so they belong to the page they were sent to. */
export type Flash = {
  notice?: 'saved' | 'stored' | 'undone' | 'deleted' | 'accountDeleted' | 'sampleAdded' | 'notSaved';
  reply?: string;
};
