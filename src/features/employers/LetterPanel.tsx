import { useState } from 'react';
import { Copy, Mail, Printer, Share2 } from 'lucide-react';
import { employerLetter } from '@core/advice';
import type { DiaryData, Employer } from '@core/demoLedger';
import type { Language } from '@core/format';
import { useSnackbar } from '@/components/Snackbar';
import { Button } from '@/components/ui/button';
import { printHtml } from '@/lib/print';
import { t } from '@/locales/i18n';

const escape = (text: string) => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);

/** Item 12: a polite letter about unpaid wages, from fixed templates and the worker's own records. */
export function LetterPanel({ data, employer, language, today }: { data: DiaryData; employer: Employer; language: Language; today: string }) {
  const [open, setOpen] = useState(false);
  const snackbar = useSnackbar();
  const letter = employerLetter(data, employer, data.profile, language, today);
  if (!open) return <Button variant="quick" onClick={() => setOpen(true)}><Mail />{t('writeLetter')}</Button>;
  if (!letter) return <p className="m-0 rounded-xl bg-secondary p-3 font-semibold">{t('letterNothing')}</p>;
  return <section aria-labelledby="letter-title" className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
    <h2 id="letter-title" className="m-0 text-lg font-bold">{t('letterTitle')}</h2>
    <p className="m-0 rounded-xl bg-background p-3 text-[15px] leading-relaxed whitespace-pre-line">{letter}</p>
    <div className="grid grid-cols-3 gap-2">
      <Button variant="outline" onClick={() => void navigator.clipboard?.writeText(letter).then(() => snackbar.show(t('copied')))}><Copy />{t('copyText')}</Button>
      <Button variant="outline" asChild>
        <a href={'https://wa.me/?text=' + encodeURIComponent(employerLetter(data, employer, data.profile, language, today, true) ?? letter)} target="_blank" rel="noreferrer"><Share2 />WhatsApp</a></Button>
      <Button variant="outline" onClick={() => printHtml(`<!doctype html><meta charset="utf-8"><title>${escape(t('letterTitle'))}</title>`
        + `<body style="font:16px/1.6 system-ui,sans-serif;max-width:640px;margin:40px auto;white-space:pre-line">${escape(letter)}</body>`)}>
        <Printer />{t('printLetter')}</Button>
    </div>
  </section>;
}
