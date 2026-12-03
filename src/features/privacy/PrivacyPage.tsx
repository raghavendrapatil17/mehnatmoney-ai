import { useState } from 'react';
import { Link } from 'react-router';
import { BarChart3, Clock, Download, EyeOff, Mail, Scale, Server, ShieldCheck, Target, Trash2, TriangleAlert, Undo2, UserRound } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Button } from '@/components/ui/button';
import { exportCsv, GRIEVANCE_CONTACT, privacySections } from '@core/privacy';
import { t } from '@/locales/i18n';

const icons = { user: UserRound, target: Target, shield: ShieldCheck, server: Server, clock: Clock, eyeoff: EyeOff, scale: Scale,
  undo: Undo2, mail: Mail, alert: TriangleAlert, chart: BarChart3 };

/** What the diary keeps, who can see it, and the worker's rights; with a download of all their data. */
export function PrivacyPage() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const [ready, setReady] = useState(false);

  function download() {
    if (!data) return;
    const url = URL.createObjectURL(new Blob([exportCsv(data, language)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mehnatmoney-diary.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setReady(true);
  }

  return <>
    <h1 className="m-0 text-2xl font-bold">{t('privacyTitle')}</h1>
    <p className="m-0 text-muted-foreground">{t('privacyIntro')}</p>
    {privacySections.map(({ icon, title, text }) => { const Icon = icons[icon]; return <section key={title} className="flex gap-3 rounded-2xl border bg-card p-4">
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" /></span>
      <div>
        <h2 className="m-0 text-lg font-bold">{t(title)}</h2>
        <p className="m-0 leading-relaxed [overflow-wrap:anywhere]">{t(text, { contact: GRIEVANCE_CONTACT })}</p>
      </div>
    </section>; })}
    <Button onClick={download}><Download />{t('downloadData')}</Button>
    {ready && <p role="status" className="m-0 font-semibold text-settled">{t('dataReady')}</p>}
    <Button asChild variant="outline"><Link to="/settings"><Trash2 />{t('deleteAccount')}</Link></Button>
  </>;
}
