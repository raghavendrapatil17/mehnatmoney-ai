import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Share2, UsersRound, XCircle } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { formatDay } from '@core/dates';
import { todayInKolkata } from '@core/demoLedger';
import { whatsappLink } from '@core/share';
import { createFamilyLink, familyLinkUntil, stopFamilyLink } from '@/lib/supabaseDiary';
import { t } from '@/locales/i18n';

/** The page the family member opens; the web app serves it without login. */
export const familyLink = (token: string) => (import.meta.env.VITE_PUBLIC_URL?.trim() || location.origin) + '/family/' + token;

/**
 * A read-only link for someone who reads for the worker. The secret is shown only when made (only its hash is kept),
 * so sharing happens straight away; the worker can stop it any time, and a new link stops the old one.
 */
export function FamilyLinkCard() {
  const { mode } = useDiary();
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const today = todayInKolkata();
  const until = useQuery({ queryKey: ['family-link'], queryFn: familyLinkUntil, enabled: mode === 'connected' });
  const [working, setWorking] = useState(false);
  const [state, setState] = useState<'failed' | 'stopped' | null>(null);

  async function run(action: () => Promise<void>) {
    setWorking(true);
    setState(null);
    try {
      await action();
    } catch {
      setState('failed');
    } finally {
      setWorking(false);
      void queryClient.invalidateQueries({ queryKey: ['family-link'] });
    }
  }

  const make = () => run(async () => {
    const url = familyLink(await createFamilyLink());
    const text = t('familyShareText', { url });
    if (navigator.share) await navigator.share({ text }).catch(() => window.open(whatsappLink(text), '_blank', 'noreferrer'));
    else window.open(whatsappLink(text), '_blank', 'noreferrer');
  });
  const stop = () => run(async () => { await stopFamilyLink(); setState('stopped'); });

  return <Card>
    <CardTitle className="flex items-center gap-2"><UsersRound aria-hidden="true" className="size-6 text-primary" />{t('familyTitle')}</CardTitle>
    <p className="m-0">{t('familyHint')}</p>
    {mode !== 'connected' ? <Alert>{t('familyConnectedOnly')}</Alert> : <>
      {until.data && <p className="m-0 font-semibold text-settled">{t('familyActive', { date: formatDay(until.data.slice(0, 10), language, today) })}</p>}
      {state === 'stopped' && <Alert>{t('familyStopped')}</Alert>}
      {state === 'failed' && <Alert variant="destructive">{t('checkFailed')}</Alert>}
      <Button variant="whatsapp" disabled={working} onClick={() => void make()}><Share2 />{t(until.data ? 'familyShare' : 'familyMake')}</Button>
      {until.data && <Button variant="outline" disabled={working} onClick={() => void stop()}><XCircle />{t('familyStop')}</Button>}
    </>}
  </Card>;
}
