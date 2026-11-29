import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useDiary, useDiscrepancy } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { EmployerPicker, Facts, ReplyBox } from '@/components/diary';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { sampleMonth, todayInKolkata } from '@core/demoLedger';
import { formatMoney } from '@core/format';
import { discrepancyReply } from '@core/reply';
import { speak } from '@/lib/speech';
import { t } from '@/locales/i18n';

export type CompareState = { employerId?: string; month?: string; fromVoice?: boolean };

/** PRD screen 6 and R10: days recorded, expected, stated and difference, shown apart from pending. */
export function ComparePage() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const state = (useLocation().state ?? {}) as CompareState;
  const employers = data?.employers.filter((employer) => !employer.archived) ?? [];
  // Open on the month of the latest employer statement, so sample or recent data shows straight away.
  const latestStatement = data?.entries.findLast((entry) => entry.kind === 'statement' && !entry.voided);
  const [employerId, setEmployerId] = useState(state.employerId || latestStatement?.employerId || employers[0]?.id || '');
  const [month, setMonth] = useState(state.month || latestStatement?.day.slice(0, 7)
    || (data?.entries.some((entry) => entry.sample) ? sampleMonth : todayInKolkata().slice(0, 7)));
  const summary = useDiscrepancy(employerId, month);
  const employer = employers.find((item) => item.id === employerId);
  const reply = employer && summary && !summary.loading ? discrepancyReply(language, employer.name, month, summary) : null;

  const spoken = useRef(false);
  useEffect(() => {
    // A voice request gets its answer read aloud once; the text stays on screen either way.
    if (state.fromVoice && reply && !spoken.current) {
      spoken.current = true;
      speak(reply, language);
    }
  }, [state.fromVoice, reply, language]);

  const difference = summary?.stated == null ? 0 : summary.expected - summary.stated;
  const pending = employer ? data?.balances[employer.id]?.pending ?? 0 : 0;

  return <>
    <h1 className="m-0 text-2xl font-bold">{t('compare')}</h1>
    <Card>
    <div className="grid gap-4 sm:grid-cols-2">
      <EmployerPicker employers={employers} value={employerId} onChange={setEmployerId} />
      <Label>{t('period')}<Input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></Label>
    </div>
    {employer && month && summary && <>
      <Facts items={[
        [t('recordedDays'), summary.days], [t('expected'), formatMoney(summary.expected, language)],
        [t('stated'), summary.stated === null ? '—' : formatMoney(summary.stated, language)],
        [t('pending'), formatMoney(pending, language)],
      ]} />
      {summary.loading ? <p className="m-0">{t('loading')}</p> : <Alert variant={difference > 0 ? 'destructive' : 'default'}>
        <strong>{summary.stated === null ? t('noStatement')
          : difference === 0 ? t('noDifference')
          : t(difference > 0 ? 'shortfall' : 'higher') + ' ' + formatMoney(Math.abs(difference), language)}</strong>
      </Alert>}
    </>}
    </Card>
    {reply && <ReplyBox text={reply} language={language} />}
  </>;
}
