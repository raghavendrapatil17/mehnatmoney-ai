import { useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, Volume2, X } from 'lucide-react';
import type { Language } from '@core/format';
import type { Flash } from '@/components/diary';
import { speak } from '@/lib/speech';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

const warnings = new Set(['notSaved']);

/**
 * The message from the last action as a pop-up at the top of the screen. It hides itself after a few
 * seconds (longer for a spoken reply), and can be heard again or closed. `id` changes with each navigation.
 */
export function Toast({ flash, id, language }: { flash: Flash; id: string; language: Language }) {
  const [closed, setClosed] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!flash.notice && !flash.reply) return;
    const timer = window.setTimeout(() => setClosed(id), flash.reply ? 15000 : 8000);
    return () => window.clearTimeout(timer);
  }, [flash.notice, flash.reply, id]);
  if ((!flash.notice && !flash.reply) || closed === id) return null;
  const warning = Boolean(flash.notice && warnings.has(flash.notice));
  const Icon = warning ? CircleAlert : CircleCheck;
  return <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-30 flex justify-center px-3">
    <div className={cn('toast-in pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border p-4 shadow-lg',
      warning ? 'bg-marigold-soft text-on-marigold-soft' : 'bg-card')}>
      <Icon aria-hidden="true" className={cn('mt-0.5 size-6 shrink-0', warning ? '' : 'text-settled')} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {flash.notice && <p className="m-0 font-bold">{t(flash.notice)}</p>}
        {flash.reply && <p className="m-0 text-[17px] leading-snug">{flash.reply}</p>}
        {flash.reply && <button type="button" onClick={() => setMissing(!speak(flash.reply!, language, () => setMissing(true)))}
          className="flex w-fit items-center gap-1.5 py-1 text-sm font-bold text-primary">
          <Volume2 aria-hidden="true" className="size-4" />{t('read')}</button>}
        {missing && <p className="m-0 text-sm">{t('noVoice')}</p>}
      </div>
      <button type="button" aria-label={t('dismiss')} onClick={() => setClosed(id)} className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground">
        <X aria-hidden="true" className="size-5" />
      </button>
    </div>
  </div>;
}
