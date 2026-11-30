import { useEffect, useMemo, useRef, useState } from 'react';
import { useSnackbar } from '@/components/snackbar';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, Mic, Volume2 } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { draftFacts } from '@core/draft.ts';
import { balanceReply } from '@core/reply.ts';
import { readAnswer } from '@core/yesNo.ts';
import type { EntryDraft } from '@core/diaryApi.ts';
import { Avatar, Button, Card, Chip, Screen, TopBar, Txt } from '@/components/ui';
import { speak, stopSpeaking } from '@/lib/speech';
import { useListen } from '@/lib/useListen';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';

/** Several entries from one sentence: each is shown, read aloud, and saved only after one Confirm (rule 3). */
export default function Batch() {
  const params = useLocalSearchParams<{ drafts?: string }>();
  const drafts = useMemo(() => (params.drafts ? JSON.parse(params.drafts) : []) as EntryDraft[], [params.drafts]);
  const { data, busy, mode, saveEntry, setFlash } = useDiary();
  const snackbar = useSnackbar();
  const { language } = useLanguage();
  const [saved, setSaved] = useState(0);
  const name = (draft: EntryDraft) => data?.employers.find((employer) => employer.id === draft.employerId)?.name ?? '';
  const facts = (draft: EntryDraft) => draftFacts(draft, name(draft), language).filter(([label]) => label !== t('employer'));
  const read = () => speak(t('batchTitle', { count: drafts.length }) + '. ' + drafts.map((draft) =>
    name(draft) + ': ' + facts(draft).map(([label, value]) => label + ' ' + value).join(', ')).join('. ') + '. ' + t('confirmQuestion'), language);

  const spoken = useRef(false);
  useEffect(() => {
    if (spoken.current || !drafts.length || !data) return;
    spoken.current = true;
    read();
  });

  async function confirm() {
    stopSpeaking();
    let latest = data;
    // One at a time, each with its own UUID, so a retry after a failure never saves twice (rule 4).
    for (const draft of drafts.slice(saved)) {
      const result = await saveEntry(draft);
      if (!result) return;
      latest = result;
      setSaved((count) => count + 1);
    }
    const reply = [t('batchSaved', { count: drafts.length }), ...[...new Set(drafts.map((draft) => draft.employerId))].map((id) => {
      const employer = latest?.employers.find((item) => item.id === id);
      return employer ? balanceReply(language, employer.name, latest!.balances[id] ?? { pending: 0, advance: 0 }) : '';
    })].filter(Boolean).join(' ');
    speak(reply, language);
    setFlash({ notice: mode === 'connected' ? 'stored' : 'saved', reply });
    router.back();
    snackbar.show(t('entrySaved'), { label: t('undoAction'), onPress: () => router.push({ pathname: '/', params: { undo: '1' } }) });
  }

  function cancel() {
    stopSpeaking();
    setFlash({ notice: 'notSaved' });
    router.back();
  }

  const answer = useListen(language, (text) => {
    const reply = readAnswer(text);
    if (!reply) return speak(t('answerUnclear'), language);
    if (reply === 'yes') void confirm();
    else cancel();
  });

  if (!data) return <Screen><Txt>{t('loading')}</Txt></Screen>;
  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('batchTitle', { count: drafts.length })} onBack={cancel} />
    <Txt variant="small">{t('batchNote')}</Txt>
    {drafts.map((draft, index) => <Card key={draft.id}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={name(draft)} />
        <Txt variant="heading" style={{ flex: 1 }}>{name(draft)}</Txt>
        {index < saved ? <Chip tone="settled" icon={Check} label={t('saved')} /> : null}
      </View>
      {facts(draft).map(([label, value]) => <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt variant="small">{label}</Txt><Txt variant="bodyStrong">{value}</Txt>
      </View>)}
    </Card>)}
    <Button variant="secondary" icon={Mic} disabled={busy || answer.listening}
      label={t(answer.listening ? 'listeningAnswer' : 'confirmByVoice')} onPress={() => { stopSpeaking(); void answer.start(); }} />
    <Button label={t('confirmAll')} icon={Check} disabled={busy} onPress={() => void confirm()} />
    <Button label={t('read')} icon={Volume2} variant="ghost" onPress={read} />
    <Button label={t('cancel')} variant="ghost" onPress={cancel} />
    <Txt variant="small" style={{ textAlign: 'center', color: colors.muted }}>{t('nothingSavedYet')}</Txt>
  </Screen>;
}
