import { Camera } from 'lucide-react';
import { t } from '@/locales/i18n';

/** Photo reading runs on the phone (ML Kit) in the Android app; the web app explains where to find it. */
export function ScanPage() {
  return <section aria-labelledby="scan-title" className="flex flex-col gap-4">
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand"><Camera className="size-6" /></span>
      <div>
        <h1 id="scan-title" className="m-0 text-2xl font-bold">{t('scanPhoto')}</h1>
        <p className="m-0 text-sm text-muted-foreground">{t('scanIntro')}</p>
      </div>
    </div>
    <p className="m-0 rounded-xl bg-marigold-soft p-4 font-semibold text-on-marigold-soft">{t('scanWeb')}</p>
  </section>;
}
