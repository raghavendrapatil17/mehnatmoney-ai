// A read-only link for someone who reads for the worker (a son, a daughter, a friend), opened in the web app without
// login. The secret is shown only when made (only its hash is kept), so it is shared straight away. A new link stops the
// old one, and the worker can stop it at any time. Also: share the app with a co-worker.
import { useState } from 'react';
import { Share, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Share2, UserPlus, UsersRound, XCircle } from 'lucide-react-native';
import { formatDay } from '@core/dates.ts';
import { todayInKolkata } from '@core/demoLedger.ts';
import { createFamilyLink, familyLinkUntil, stopFamilyLink } from '@core/diaryApi.ts';
import { t } from '@core/i18n.ts';
import { Button, Card, Notice, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

/** Where the web app is hosted; the family page lives there. Without it these cards are hidden. */
const webUrl = process.env.EXPO_PUBLIC_WEB_URL?.trim().replace(/\/$/, '');

export function FamilyLinkCard() {
  const { mode } = useDiary();
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const today = todayInKolkata();
  const until = useQuery({ queryKey: ['family-link'], queryFn: familyLinkUntil, enabled: mode === 'connected' && Boolean(webUrl) });
  const [working, setWorking] = useState(false);
  const [state, setState] = useState<'failed' | 'stopped' | null>(null);
  if (!webUrl) return null;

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

  return <Card>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <UsersRound color={colors.primary} size={22} /><Txt variant="heading" style={{ flex: 1 }}>{t('familyTitle')}</Txt>
    </View>
    <Txt>{t('familyHint')}</Txt>
    {mode !== 'connected' ? <Notice tone="grey"><Txt>{t('familyConnectedOnly')}</Txt></Notice> : <>
      {until.data && <Txt variant="bodyStrong" style={{ color: colors.settled }}>
        {t('familyActive', { date: formatDay(until.data.slice(0, 10), language, today) })}</Txt>}
      {state === 'stopped' && <Notice tone="settled"><Txt>{t('familyStopped')}</Txt></Notice>}
      {state === 'failed' && <Notice tone="red"><Txt>{t('checkFailed')}</Txt></Notice>}
      <Button label={t(until.data ? 'familyShare' : 'familyMake')} icon={Share2} variant="whatsapp" disabled={working}
        onPress={() => void run(async () => {
          const url = webUrl + '/family/' + await createFamilyLink();
          await Share.share({ message: t('familyShareText', { url }) });
        })} />
      {until.data && <Button label={t('familyStop')} icon={XCircle} variant="secondary" disabled={working}
        onPress={() => void run(async () => { await stopFamilyLink(); setState('stopped'); })} />}
    </>}
  </Card>;
}

/** Share the app with a co-worker, in the worker's own language. Only the app's public address is sent. */
export function InviteCard() {
  if (!webUrl) return null;
  return <Card>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <UserPlus color={colors.primary} size={22} /><Txt variant="heading" style={{ flex: 1 }}>{t('inviteTitle')}</Txt>
    </View>
    <Txt>{t('inviteHint')}</Txt>
    <Button label={t('inviteButton')} icon={Share2} variant="whatsapp"
      onPress={() => void Share.share({ message: t('inviteMessage', { url: webUrl }) }).catch(() => undefined)} />
  </Card>;
}
