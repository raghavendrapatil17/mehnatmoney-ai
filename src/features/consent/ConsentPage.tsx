import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Mic } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/lib/supabaseDiary';
import { t } from '@/locales/i18n';

/** PRD screen 1: language and consent. Nothing is saved before the worker agrees. */
export function ConsentPage() {
  const { busy, checking, connect, startDemo } = useDiary();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [agreed, setAgreed] = useState(false);
  const waiting = busy || checking;

  async function open(path: string) {
    if (await connect(language)) navigate(path);
  }

  return <Card>
    <CardHeader>
      <p className="m-0 text-sm font-bold uppercase tracking-wide text-primary">{t('consentTitle')}</p>
      <CardTitle as="h1">{t('welcome')}</CardTitle>
    </CardHeader>
    <CardContent>
      {supabase ? <>
        <CardDescription className="text-base text-foreground">{t('consentSaved')}</CardDescription>
        <CardDescription>{t('connectedNotice')}</CardDescription>
        <label className="flex min-h-14 items-center gap-3 rounded-lg border-2 border-input px-4 font-bold">
          <Checkbox checked={agreed} disabled={waiting} onCheckedChange={(value) => setAgreed(value === true)} />
          <span>{t('consentAgree')}</span>
        </label>
        {!agreed && <p className="m-0 text-muted-foreground">{t('consentRequired')}</p>}
        <div className="flex flex-wrap gap-3">
          <Button size="lg" disabled={!agreed || waiting} onClick={() => void open('/')}>
            {t(waiting ? 'connecting' : 'connectDiary')}
          </Button>
          <Button size="lg" variant="outline" disabled={!agreed || waiting} onClick={() => void open('/voice')}>
            <Mic />{t('voice')}
          </Button>
        </div>
      </> : <CardDescription>{t('connectionSetup')}</CardDescription>}
      <p className="m-0 border-t pt-4 text-muted-foreground">{t('demoNote')} {t('privacy')}</p>
      <Button variant="secondary" className="self-start" disabled={waiting} onClick={() => { startDemo(); navigate('/'); }}>
        {t('start')}
      </Button>
    </CardContent>
  </Card>;
}
