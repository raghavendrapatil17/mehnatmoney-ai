import { Lightbulb, Volume2 } from 'lucide-react';
import type { DiaryData } from '@core/demoLedger';
import { insights } from '@core/advice';
import type { Language } from '@core/format';
import { speak } from '@/lib/speech';
import { cn } from '@/lib/utils';
import { t } from '@/locales/i18n';

const tones = { red: 'border-l-destructive', marigold: 'border-l-marigold', green: 'border-l-settled' };

/** "For you": what the worker's own records show (items 6-9), as fixed sentences. Hidden when there is nothing to say. */
export function InsightsCard({ data, today, language }: { data: DiaryData; today: string; language: Language }) {
  const lines = insights(data, today, language);
  if (!lines.length) return null;
  return <section aria-labelledby="insights-title" className="flex flex-col gap-2.5 rounded-2xl border bg-card p-4 shadow-sm">
    <div className="flex items-center gap-2">
      <Lightbulb aria-hidden="true" className="size-5 text-primary" />
      <h2 id="insights-title" className="m-0 flex-1 text-lg font-bold">{t('insightsTitle')}</h2>
      <button type="button" aria-label={t('read')} className="grid size-11 place-items-center rounded-full text-primary"
        onClick={() => speak(lines.map((line) => line.text).join(' '), language)}><Volume2 className="size-5" /></button>
    </div>
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {lines.map((line) => <li key={line.key} className={cn('rounded-lg border-l-4 bg-background px-3 py-2 text-[15px] leading-snug', tones[line.tone])}>
        {line.text}</li>)}
    </ul>
  </section>;
}
