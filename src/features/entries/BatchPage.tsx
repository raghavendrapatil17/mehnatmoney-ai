import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Check, Volume2, X } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useLanguage } from '@/app/language';
import { Avatar, Chip, type Flash } from '@/components/diary';
import { Button } from '@/components/ui/button';
import { useSnackbar } from '@/components/Snackbar';
import { draftFacts } from '@core/draft';
import { balanceReply } from '@core/reply';
import type { EntryDraft } from '@/lib/supabaseDiary';
import { speak } from '@/lib/speech';
import { t } from '@/locales/i18n';
import { VoiceAnswer } from './EntryPage';

export type BatchState = { drafts?: EntryDraft[] };

/** Several entries from one sentence: each is shown, read aloud, and saved only after one Confirm (rule 3). */
export function BatchPage() {
  const { data, busy, mode, saveEntries } = useDiary();
  const snackbar = useSnackbar();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const given = (useLocation().state as BatchState | null)?.drafts ?? [];
  // The worker can take out any day before confirming (for example a day they did not work).
  const [drafts, setDrafts] = useState(given);
  const [saved, setSaved] = useState(0);
  const name = (draft: EntryDraft) => data?.employers.find((employer) => employer.id === draft.employerId)?.name ?? '';
  const read = () => speak(t('batchTitle', { count: drafts.length }) + '. ' + drafts.map((draft) =>
    draftFacts(draft, name(draft), language).map(([label, value]) => label + ' ' + value).join(', ')).join('. ')
    + '. ' + t('confirmQuestion'), language);
  const spoken = useRef(false);
  useEffect(() => {
    if (spoken.current || !drafts.length) return;
    spoken.current = true;
    read();
  });
  if (!data) return <p>{t('loading')}</p>;
  if (!drafts.length) return <p>{t('noEntries')}</p>;

  async function confirm() {
    // All together in one transaction: every entry is saved or none is. Each keeps its own UUID, so retrying
    // after a failure never saves anything twice (rule 4).
    const latest = await saveEntries(drafts);
    if (!latest) return;
    setSaved(drafts.length);
    const employers = [...new Set(drafts.map((draft) => draft.employerId))];
    const reply = [t('batchSaved', { count: drafts.length }), ...employers.map((id) => {
      const employer = latest!.employers.find((item) => item.id === id);
      return employer ? balanceReply(language, employer.name, latest!.balances[id] ?? { pending: 0, advance: 0 }) : '';
    })].filter(Boolean).join(' ');
    speak(reply, language);
    navigate('/', { state: { notice: mode === 'connected' ? 'stored' : 'saved', reply } satisfies Flash });
    snackbar.show(t('entrySaved'), { label: t('undoAction'), onClick: () => navigate('/', { state: { undo: true } }) });
  }

  return <section aria-labelledby="batch-title" className="flex flex-col gap-4">
    <h1 id="batch-title" className="m-0 text-2xl font-bold">{t('batchTitle', { count: drafts.length })}</h1>
    <p className="m-0 text-muted-foreground">{t('batchNote')}</p>
    <ol className="m-0 flex list-none flex-col gap-3 p-0">
      {drafts.map((draft, index) => <li key={draft.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Avatar name={name(draft)} />
          <span className="flex-1 text-lg font-bold">{name(draft)}</span>
          {index < saved ? <Chip tone="settled" icon={Check} label={t('saved')} />
            : <Chip label={t(draft.paymentAmount !== undefined ? 'workAndPayment' : draft.kind)} />}
          {!saved && drafts.length > 1 && <Button variant="ghost" size="sm" aria-label={t('removeThis') + ': ' + (draft.day)}
            onClick={() => setDrafts((current) => current.filter((item) => item.id !== draft.id))}><X /></Button>}
        </div>
        <dl className="m-0 grid grid-cols-2 gap-2">
          {draftFacts(draft, name(draft), language).filter(([label]) => label !== t('employer') && label !== t('type'))
            .map(([label, value]) => <div key={label} className="rounded-lg bg-background px-3 py-2">
              <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
              <dd className="tabular m-0 text-lg font-bold">{value}</dd>
            </div>)}
        </dl>
      </li>)}
    </ol>
    <VoiceAnswer language={language} busy={busy} onAnswer={(answer) => {
      if (answer === 'yes') void confirm();
      else navigate('/', { state: { notice: 'notSaved' } satisfies Flash });
    }} />
    <Button size="lg" disabled={busy} onClick={() => void confirm()}><Check strokeWidth={2.6} />{t('confirmAll')}</Button>
    <Button variant="ghost" className="text-primary" onClick={read}><Volume2 />{t('read')}</Button>
    <Button variant="ghost" onClick={() => navigate('/', { state: { notice: 'notSaved' } satisfies Flash })}>{t('cancel')}</Button>
    <p className="m-0 text-center text-sm text-muted-foreground">{t('nothingSavedYet')}</p>
  </section>;
}
