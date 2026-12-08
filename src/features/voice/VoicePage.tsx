import { useNavigate } from 'react-router';
import { count } from '@/lib/usage';
import { MicOff, PencilLine } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { supabase } from '@/lib/supabaseDiary';
import { t } from '@/locales/i18n';
import { useLanguage } from '@/app/language';
import type { Flash } from '@/components/diary';
import { lastUndoable, periodSummary, todayInKolkata } from '@core/demoLedger';
import { balanceReply, cashReply, earningsReply } from '@core/reply';
import { cashInHand, savingsProgress } from '@core/money';
import { weekReply, weekSummary } from '@core/insights';
import type { LoanState } from '@/features/loans/LoanPage';
import { knownParty } from '@core/loans';
import type { SpendState } from '@/features/spend/SpendPage';
import { speak } from '@/lib/speech';
import { matchVoiceEmployer, voiceEntryFields } from '@core/voiceEntry';
import { buildDraft } from '@core/draft';
import type { EntryDraft } from '@/lib/supabaseDiary';
import type { BatchState } from '@/features/entries/BatchPage';
import type { CompareState } from '@/features/compare/ComparePage';
import type { EntryState } from '@/features/entries/EntryPage';
import { diaryMonth } from '../../../supabase/functions/_shared/diaryDates';
import type { VoiceCommand } from '../../../supabase/functions/_shared/voiceCommand';
import { BrowserVoice } from './BrowserVoice';
import { ServerVoice, type VoiceFeedback } from './ServerVoice';

/**
 * "browser" (default): the browser's speech recognition and the rule parser, no API keys, works in the demo.
 * "server": the OpenAI transcribe and parse-command Edge Functions, which need keys and a saved diary.
 */
const engine = import.meta.env.VITE_VOICE_ENGINE === 'server' ? 'server' : 'browser';

/** PRD screen 3: listen, show the transcript, and turn the parsed command into a draft or an answer. */
export function VoicePage() {
  const { mode, data, leave } = useDiary();
  const { language } = useLanguage();
  const navigate = useNavigate();

  /** The app, not the AI, finds the employer and builds the reply from recorded values. */
  function handleCommand(command: VoiceCommand, all?: VoiceCommand[]): VoiceFeedback | null {
    if (!data) return 'voiceClarify';
    const today = todayInKolkata();
    const employers = data.employers.filter((employer) => !employer.archived);
    // Several entries in one sentence: one draft each, all shown together before a single Confirm.
    if (all && all.length > 1) {
      const drafts: EntryDraft[] = [];
      for (const item of all) {
        const fields = voiceEntryFields(item, employers, today);
        const built: ReturnType<typeof buildDraft> | null = fields && buildDraft({ ...fields, entries: [...data.entries, ...drafts], employers, today, voice: true,
          newId: () => crypto.randomUUID() });
        // A day already recorded for that employer is left out (several days in one sentence often overlap).
        if (built === 'duplicate') continue;
        if (!built || typeof built === 'string') return 'voiceClarify';
        drafts.push(built);
      }
      if (!drafts.length) return 'voiceClarify';
      navigate('/entries/batch', { state: { drafts } satisfies BatchState });
      return null;
    }
    const draft = voiceEntryFields(command, employers, today);
    if (draft) {
      navigate('/entries/new', { state: { voice: draft, spokenName: command.employer_name ?? undefined } satisfies EntryState });
      return null;
    }

    // The worker's own money: spending is a draft to confirm; "how much do I have" is answered from saved records.
    if (command.intent === 'RECORD_INCOME') {
      navigate('/spend', { state: { income: true, voice: {
        amount: command.paid_rupees === null ? '' : String(command.paid_rupees), category: command.category === 'family' ? 'family' : 'other',
        day: command.date_ref ?? today, income: true,
      } } satisfies SpendState });
      return null;
    }
    // Udhaar: the person or shop is in employer_name; matched to a name already in the diary when spelled the same.
    if (command.intent === 'RECORD_BORROW' || command.intent === 'RECORD_REPAY') {
      navigate('/loans', { state: { voice: {
        party: knownParty(command.employer_name, data.entries), amount: command.paid_rupees === null ? '' : String(command.paid_rupees),
        day: command.date_ref ?? today, repay: command.intent === 'RECORD_REPAY', goods: Boolean(command.goods),
      } } satisfies LoanState });
      return null;
    }
    if (command.intent === 'RECORD_EXPENSE') {
      navigate('/spend', { state: { voice: {
        amount: command.spent_rupees === null ? '' : String(command.spent_rupees), category: command.category ?? '',
        day: command.date_ref ?? today,
      } } satisfies SpendState });
      return null;
    }
    if (command.intent === 'GET_RIGHTS' && command.topic) {
      count('rights_asked');
      // Answers come only from fixed, checked text (rule 9); the parser only chose the topic.
      const reply = t(`rights_${command.topic}_a`) + ' ' + t('rightsNote');
      speak(reply, language);
      navigate('/', { state: { reply } satisfies Flash });
      return null;
    }
    if (command.intent === 'GET_WEEK') {
      const reply = weekReply(language, weekSummary(data.entries, today));
      speak(reply, language);
      navigate('/', { state: { reply } satisfies Flash });
      return null;
    }
    if (command.intent === 'GET_CASH') {
      const month = command.period_ref ? diaryMonth(command.period_ref, today) : undefined;
      const goal = data.profile.goal ? savingsProgress(data.entries, today.slice(0, 7), data.profile.goal) : undefined;
      const reply = cashReply(language, cashInHand(data.entries, month), month ? undefined : goal);
      speak(reply, language);
      navigate('/', { state: { reply } satisfies Flash });
      return null;
    }

    const match = matchVoiceEmployer(command.employer_name, employers);
    const employer = match.employer;
    const missing = match.candidates.length > 1 ? 'voiceEmployerAmbiguous' : 'voiceEmployerMissing';
    switch (command.intent) {
      case 'ADD_EMPLOYER':
        // Never created silently: the worker reviews and confirms the new employer.
        if (!command.employer_name) return 'voiceClarify';
        speak(t('replyAddEmployer', { name: command.employer_name }), language);
        navigate('/employers', { state: { name: command.employer_name } });
        return null;
      case 'GET_PENDING': {
        if (!employer) return missing;
        const reply = balanceReply(language, employer.name, data.balances[employer.id] ?? { pending: 0, advance: 0 });
        speak(reply, language);
        navigate(`/employers/${employer.id}`, { state: { reply } satisfies Flash });
        return null;
      }
      case 'GET_EARNINGS': {
        if (command.employer_name && !employer) return missing;
        const month = diaryMonth(command.period_ref ?? 'this_month', today);
        const reply = earningsReply(language, month, periodSummary(data.entries, month, employer?.id).earned, employer?.name);
        speak(reply, language);
        navigate('/voice', { replace: true, state: { reply } satisfies Flash });
        return null;
      }
      case 'CHECK_DISCREPANCY':
        if (command.employer_name && !employer) return missing;
        navigate('/compare', { state: {
          employerId: employer?.id, month: command.period_ref ? diaryMonth(command.period_ref, today) : undefined, fromVoice: true,
        } satisfies CompareState });
        return null;
      case 'UNDO_LAST':
        // Undo also needs a Confirm tap, on the home screen.
        if (!lastUndoable(data.entries)) return 'voiceNoUndo';
        speak(t('replyConfirmUndo'), language);
        navigate('/', { state: { undo: true } });
        return null;
      case 'CANCEL': return 'voiceCancelled';
      case 'UNKNOWN': return 'voiceUnknown';
      default: return 'voiceClarify';
    }
  }

  if (engine === 'browser') {
    return <BrowserVoice language={language} employers={data?.employers.filter((employer) => !employer.archived) ?? []}
      onCommand={handleCommand} onManual={() => navigate('/entries/new')} />;
  }

  // The demo has no signed-in user, so the server would refuse every recording. Say why, and offer the way forward.
  if (mode !== 'connected') return <Card>
    <CardTitle as="h1">{t('voice')}</CardTitle>
    <Alert><MicOff aria-hidden="true" className="size-6" />{t(supabase ? 'voiceNeedsDiary' : 'voiceNoServer')}</Alert>
    <div className="flex flex-wrap gap-3">
      {supabase && <Button size="lg" onClick={() => { leave(); navigate('/'); }}>{t('connectDiary')}</Button>}
      <Button size="lg" variant="outline" onClick={() => navigate('/entries/new')}><PencilLine />{t('manualEntry')}</Button>
    </div>
  </Card>;

  return <ServerVoice connected language={language} onCommand={handleCommand}
    onManual={() => navigate('/entries/new')} />;
}
