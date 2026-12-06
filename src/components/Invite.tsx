import { Share2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { whatsappLink } from '@core/share';
import { t } from '@/locales/i18n';

/** Share the app with a co-worker, in the worker's own language. Only the app's public address is sent. */
export function InviteCard() {
  async function share() {
    const text = t('inviteMessage', { url: import.meta.env.VITE_PUBLIC_URL?.trim() || location.origin });
    if (navigator.share) await navigator.share({ text }).catch(() => undefined);
    else window.open(whatsappLink(text), '_blank', 'noreferrer');
  }
  return <Card>
    <CardTitle className="flex items-center gap-2"><UserPlus aria-hidden="true" className="size-6 text-primary" />{t('inviteTitle')}</CardTitle>
    <p className="m-0">{t('inviteHint')}</p>
    <Button variant="whatsapp" onClick={() => void share()}><Share2 />{t('inviteButton')}</Button>
  </Card>;
}
