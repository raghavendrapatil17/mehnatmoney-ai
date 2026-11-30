import { useState } from 'react';
import { Link } from 'react-router';
import { Download, EyeOff, ShieldCheck, Trash2, UserRound, Scale } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Button } from '@/components/ui/button';
import { exportCsv } from '@core/privacy';
import { t } from '@/locales/i18n';

const sections = [
  { icon: UserRound, title: 'privacyStoreTitle', text: 'privacyStore' },
  { icon: ShieldCheck, title: 'privacyWhoTitle', text: 'privacyWho' },
  { icon: EyeOff, title: 'privacyNeverTitle', text: 'privacyNever' },
  { icon: Scale, title: 'privacyRightsTitle', text: 'privacyRights' },
] as const;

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
    {sections.map(({ icon: Icon, title, text }) => <section key={title} className="flex gap-3 rounded-2xl border bg-card p-4">
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" /></span>
      <div>
        <h2 className="m-0 text-lg font-bold">{t(title)}</h2>
        <p className="m-0 leading-relaxed">{t(text)}</p>
      </div>
    </section>)}
    <Button onClick={download}><Download />{t('downloadData')}</Button>
    {ready && <p role="status" className="m-0 font-semibold text-settled">{t('dataReady')}</p>}
    <Button asChild variant="outline"><Link to="/settings"><Trash2 />{t('deleteAccount')}</Link></Button>
  </>;
}
