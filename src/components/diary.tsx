// Khata Green building blocks for the web app; they mirror apps/mobile/src/components/ui.tsx.
import { useState, type ReactNode } from 'react';
import { Check, Pencil, Volume2, type LucideIcon } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import type { Employer } from '@core/demoLedger';
import type { Language } from '@core/format';
import { speak } from '@/lib/speech';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

/** Label above a big number; two per row on a phone. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="m-0 grid grid-cols-2 gap-2">
    {items.map(([label, value]) => <div key={label} className="min-w-0 rounded-lg bg-muted px-3 py-2.5">
      <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
      <dd className="tabular m-0 text-xl font-bold break-words">{value}</dd>
    </div>)}
  </dl>;
}

export function Stat({ label, value, inverse, className }: { label: string; value: ReactNode; inverse?: boolean; className?: string }) {
  return <div className={cn('min-w-0 flex-1 rounded-lg px-3 py-2.5', inverse ? 'bg-white/10' : 'border bg-card', className)}>
    <div className={cn('text-sm font-semibold', inverse ? 'text-on-primary-soft' : 'text-muted-foreground')}>{label}</div>
    <div className={cn('tabular text-xl font-bold', inverse && 'text-white')}>{value}</div>
  </div>;
}

/** A row in the confirm sheet: label on the left, amount on the right. */
export function AmountRow({ label, value, strong, last, minus }: {
  label: string; value: string; strong?: boolean; last?: boolean; minus?: boolean;
}) {
  return <div className={cn('flex min-h-13 items-center justify-between gap-3 py-2', !last && 'border-b')}>
    <span className={cn('text-lg', strong ? 'font-bold text-primary' : 'text-foreground/80')}>{label}</span>
    <span className={cn('tabular flex items-baseline gap-1 font-bold', strong ? 'text-[26px] text-primary' : 'text-[22px]')}>
      {minus && <span aria-hidden="true">−</span>}<span>{value}</span>
    </span>
  </div>;
}

type Tone = 'green' | 'red' | 'marigold' | 'settled' | 'grey';
const tones: Record<Tone, string> = {
  green: 'bg-secondary text-primary',
  red: 'bg-destructive-soft text-destructive-ink',
  marigold: 'bg-marigold-soft text-on-marigold-soft',
  settled: 'bg-settled-soft text-[#05603A]',
  grey: 'bg-muted text-foreground/80',
};

export function Chip({ label, tone = 'green', icon: Icon }: { label: string; tone?: Tone; icon?: LucideIcon }) {
  return <span className={cn('inline-flex h-7 w-fit items-center gap-1 rounded-full px-3 text-[13px] font-bold', tones[tone])}>
    {Icon && <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.4} />}{label}
  </span>;
}

const avatarColors = ['bg-[#E8E4FB] text-[#4B3BA6]', 'bg-[#FDE7D7] text-[#9A3D0C]', 'bg-[#DDF0F8] text-[#0B5876]',
  'bg-[#F9E0EC] text-[#8E1F5B]', 'bg-[#E6F2D9] text-[#3E6512]'];

/** First letter of a name, keeping a Hindi or Kannada vowel sign with it ("सु", "ಸು"). */
export function initials(name: string) {
  const chars = Array.from(name.trim());
  if (!chars.length) return '?';
  return chars[1] && /\p{M}/u.test(chars[1]) ? chars[0] + chars[1] : chars[0].toUpperCase();
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const sum = Array.from(name).reduce((total, char) => total + char.charCodeAt(0), 0);
  return <span aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.42 }}
    className={cn('grid shrink-0 place-items-center rounded-full font-bold', avatarColors[sum % avatarColors.length])}>
    {initials(name)}
  </span>;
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
  return <Alert className="border-settled/30 bg-settled-soft text-foreground">
    <p className="m-0 text-lg font-semibold">{text}</p>
    <Button variant="ghost" size="sm" className="self-start px-0 text-primary" onClick={() => setMissing(!speak(text, language, () => setMissing(true)))}>
      <Volume2 />{t('read')}
    </Button>
    {missing && <p className="m-0">{t('noVoice')}</p>}
  </Alert>;
}

export function ConfirmActions({ onConfirm, onEdit, onCancel, busy, confirmLabel, destructive }: {
  onConfirm: () => void; onEdit?: () => void; onCancel?: () => void; busy: boolean; confirmLabel?: string; destructive?: boolean;
}) {
  return <div className="flex flex-col gap-2">
    <div className="grid grid-cols-[1fr_2fr] gap-2.5">
      {onEdit ? <Button variant="outline" disabled={busy} onClick={onEdit}><Pencil />{t('edit')}</Button>
        : onCancel && <Button variant="outline" disabled={busy} onClick={onCancel}>{t('cancel')}</Button>}
      <Button variant={destructive ? 'destructive' : 'default'} disabled={busy} onClick={onConfirm}
        className={cn(!onEdit && !onCancel && 'col-span-2')}>
        {!destructive && <Check strokeWidth={2.6} />}{confirmLabel ?? t('confirm')}
      </Button>
    </div>
    {onEdit && onCancel && <Button variant="ghost" disabled={busy} onClick={onCancel} className="text-primary">{t('cancel')}</Button>}
  </div>;
}

/** One-off messages carried in navigation state, so they belong to the page they were sent to. */
export type Flash = {
  notice?: 'saved' | 'stored' | 'undone' | 'deleted' | 'accountDeleted' | 'sampleAdded' | 'notSaved' | 'profileSaved';
  reply?: string;
};
