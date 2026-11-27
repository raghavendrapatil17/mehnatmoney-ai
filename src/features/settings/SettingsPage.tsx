import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Trash2, UserPlus } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { LanguageSwitch } from '@/app/LanguageSwitch';
import { ConfirmActions, type Flash } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { todayInKolkata } from '@/lib/demoLedger';
import { supabase } from '@/lib/supabaseDiary';
import { t } from '@/locales/i18n';
import { diaryMonth } from '../../../supabase/functions/_shared/diaryDates';
import { resetGuide } from '@/features/home/Guide';

/** PRD screen 7: language and delete my data (R12). */
export function SettingsPage() {
  const { mode, data, busy, leave, addSample, clearDemo, deleteEverything } = useDiary();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const sampleName = t('sampleEmployerName');
  const hasSample = data?.employers.some((employer) => employer.name === sampleName) ?? false;

  async function erase() {
    if (mode === 'connected') {
      if (await deleteEverything()) navigate('/', { replace: true, state: { notice: 'accountDeleted' } satisfies Flash });
      return;
    }
    if (await clearDemo()) {
      setConfirming(false);
      navigate('/settings', { replace: true, state: { notice: 'deleted' } satisfies Flash });
    }
  }

  async function seed() {
    if (await addSample(sampleName, diaryMonth('last_month', todayInKolkata()))) {
      navigate('/compare', { state: { notice: 'sampleAdded' } satisfies Flash });
    }
  }

  return <>
    <Card>
      <CardHeader><CardTitle as="h1">{t('settings')}</CardTitle></CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2"><span className="font-semibold">{t('language')}</span><LanguageSwitch /></div>
        <p className="m-0">{t(mode === 'connected' ? 'connectedNotice' : 'privacy')}</p>
        {mode === 'demo' && supabase && <Button variant="outline" className="self-start" onClick={leave}>{t('connectDiary')}</Button>}
        <Button variant="outline" className="self-start" onClick={() => { resetGuide(); navigate('/'); }}>{t('showGuide')}</Button>
      </CardContent>
    </Card>

    {mode === 'connected' && !hasSample && <Card>
      <CardTitle>{t('addSample')}</CardTitle>
      <p className="m-0">{t('sampleNote')}</p>
      <Button variant="outline" className="self-start" disabled={busy} onClick={() => void seed()}>
        <UserPlus />{t(busy ? 'connecting' : 'addSample')}
      </Button>
    </Card>}

    <Card className="border-destructive/40">
      <CardTitle>{t(mode === 'connected' ? 'deleteAccount' : 'clear')}</CardTitle>
      {!confirming ? <Button variant="destructive" size="lg" className="self-start" disabled={busy} onClick={() => setConfirming(true)}>
        <Trash2 />{t(mode === 'connected' ? 'deleteAccount' : 'clear')}
      </Button> : <>
        <Alert variant="destructive">{t(mode === 'connected' ? 'confirmDeleteAccount' : 'confirmClear')}</Alert>
        <ConfirmActions busy={busy} destructive confirmLabel={t(mode === 'connected' ? 'deleteAccount' : 'clear')}
          onConfirm={() => void erase()} onCancel={() => setConfirming(false)} />
      </>}
    </Card>
  </>;
}
