import { useEffect, useRef, useState } from 'react';
import { count } from '@/lib/usage';
import { Animated, Easing, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mic, PencilLine, Square, X } from 'lucide-react-native';
import { languageNames, t } from '@core/i18n.ts';
import { lastUndoable, periodSummary, todayInKolkata } from '@core/demoLedger.ts';
import { balanceReply, cashReply, earningsReply } from '@core/reply.ts';
import { cashInHand, savingsProgress } from '@core/money.ts';
import { knownParty } from '@core/loans.ts';
import { weekReply, weekSummary } from '@core/insights.ts';
import { understandAll } from '@core/ruleParser.ts';
import { buildDraft } from '@core/draft.ts';
import type { EntryDraft } from '@core/diaryApi.ts';
import { newId } from '@/lib/supabase';
import { matchVoiceEmployer, voiceEntryFields } from '@core/voiceEntry.ts';
import type { VoiceCommand } from '../../../supabase/functions/_shared/voiceCommand.ts';
import { diaryMonth } from '../../../supabase/functions/_shared/diaryDates.ts';
import { Button, Txt } from '@/components/ui';
import { speak, stopSpeaking } from '@/lib/speech';
import { MAX_SECONDS, useListen } from '@/lib/useListen';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, fonts, radius } from '@/theme';

type Feedback = 'voiceClarify' | 'voiceUnknown' | 'voiceCancelled' | 'voiceNoUndo' | 'voiceEmployerMissing' | 'voiceEmployerAmbiguous';

/** PRD screen 3: listen, show the words live, then turn them into a draft or a spoken answer. */
export default function Voice() {
  const { data, setFlash } = useDiary();
  const { language } = useLanguage();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [seconds, setSeconds] = useState(0);
  const listen = useListen(language, (text) => {
    const commands = understandAll(text, { today: todayInKolkata(), employers: active() });
    const result = commands.length > 1 ? handleMany(commands) : handle(commands[0]);
    count(result ? 'voice_unclear' : 'voice_understood');
    if (result) {
      setFeedback(result);
      speak(t(result), language);
    }
  });
  const pulse = useRef(new Animated.Value(0)).current;

  const active = () => data?.employers.filter((employer) => !employer.archived) ?? [];

  // The mic tap that opened this screen was the one tap: start listening straight away.
  useEffect(() => {
    stopSpeaking();
    void listen.start();
  }, []);

  useEffect(() => {
    if (listen.error) speak(t(listen.error), language);
  }, [listen.error, language]);

  useEffect(() => {
    if (!listen.listening) return;
    setSeconds(0);
    const timer = setInterval(() => setSeconds((value) => Math.min(value + 1, MAX_SECONDS)), 1000);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => { clearInterval(timer); loop.stop(); };
  }, [listen.listening, pulse]);

  /** The app, not the parser, finds the employer and builds every reply from recorded values. */
  /** Several entries in one sentence: one draft each, all shown together before a single Confirm. */
  function handleMany(commands: VoiceCommand[]): Feedback | null {
    if (!data) return 'voiceClarify';
    const today = todayInKolkata();
    const employers = active();
    const drafts: EntryDraft[] = [];
    for (const command of commands) {
      const fields = voiceEntryFields(command, employers, today);
      const built = fields ? buildDraft({ ...fields, entries: [...data.entries, ...drafts], employers, today, voice: true, newId }) : 'invalid';
      // A day already recorded for that employer is left out (several days in one sentence often overlap).
      if (built === 'duplicate') continue;
      if (typeof built === 'string') return 'voiceClarify';
      drafts.push(built);
    }
    if (!drafts.length) return 'voiceClarify';
    router.replace({ pathname: '/batch', params: { drafts: JSON.stringify(drafts) } });
    return null;
  }

  function handle(command: VoiceCommand): Feedback | null {
    if (!data) return 'voiceClarify';
    const today = todayInKolkata();
    const employers = active();
    const draft = voiceEntryFields(command, employers, today);
    if (draft) {
      router.replace({ pathname: '/entry', params: { voice: JSON.stringify(draft), spoken: command.employer_name ?? '' } });
      return null;
    }
    // The worker's own money: spending is a draft to confirm; "how much do I have" is answered from saved records.
    if (command.intent === 'RECORD_INCOME') {
      router.replace({ pathname: '/spend', params: { income: '1', voice: JSON.stringify({
        amount: command.paid_rupees === null ? '' : String(command.paid_rupees), category: command.category === 'family' ? 'family' : 'other',
        day: command.date_ref ?? today, income: true,
      }) } });
      return null;
    }
    // Udhaar: the person or shop is in employer_name; matched to a name already in the diary when spelled the same.
    if (command.intent === 'RECORD_BORROW' || command.intent === 'RECORD_REPAY') {
      router.replace({ pathname: '/loans', params: { voice: JSON.stringify({
        party: knownParty(command.employer_name, data.entries), amount: command.paid_rupees === null ? '' : String(command.paid_rupees),
        day: command.date_ref ?? today, repay: command.intent === 'RECORD_REPAY', goods: Boolean(command.goods),
      }) } });
      return null;
    }
    if (command.intent === 'RECORD_EXPENSE') {
      router.replace({ pathname: '/spend', params: { voice: JSON.stringify({
        amount: command.spent_rupees === null ? '' : String(command.spent_rupees), category: command.category ?? '',
        day: command.date_ref ?? today,
      }) } });
      return null;
    }
    if (command.intent === 'GET_RIGHTS' && command.topic) {
      count('rights_asked');
      // Answers come only from fixed, checked text (rule 9); the parser only chose the topic.
      const reply = t(`rights_${command.topic}_a`) + ' ' + t('rightsNote');
      speak(reply, language);
      setFlash({ reply });
      router.back();
      return null;
    }
    if (command.intent === 'GET_WEEK') {
      const reply = weekReply(language, weekSummary(data.entries, today));
      speak(reply, language);
      setFlash({ reply });
      router.back();
      return null;
    }
    if (command.intent === 'GET_CASH') {
      const month = command.period_ref ? diaryMonth(command.period_ref, today) : undefined;
      const goal = data.profile.goal ? savingsProgress(data.entries, today.slice(0, 7), data.profile.goal) : undefined;
      const reply = cashReply(language, cashInHand(data.entries, month), month ? undefined : goal);
      speak(reply, language);
      setFlash({ reply });
      router.back();
      return null;
    }

    const match = matchVoiceEmployer(command.employer_name, employers);
    const employer = match.employer;
    const missing: Feedback = match.candidates.length > 1 ? 'voiceEmployerAmbiguous' : 'voiceEmployerMissing';
    const answer = (reply: string) => {
      speak(reply, language);
      setFlash({ reply });
    };
    switch (command.intent) {
      case 'ADD_EMPLOYER':
        if (!command.employer_name) return 'voiceClarify';
        speak(t('replyAddEmployer', { name: command.employer_name }), language);
        router.replace({ pathname: '/employer/new', params: { name: command.employer_name } });
        return null;
      case 'GET_PENDING':
        if (!employer) return missing;
        answer(balanceReply(language, employer.name, data.balances[employer.id] ?? { pending: 0, advance: 0 }));
        router.replace(`/employer/${employer.id}`);
        return null;
      case 'GET_EARNINGS': {
        if (command.employer_name && !employer) return missing;
        const month = diaryMonth(command.period_ref ?? 'this_month', today);
        answer(earningsReply(language, month, periodSummary(data.entries, month, employer?.id).earned, employer?.name));
        router.back();
        return null;
      }
      case 'CHECK_DISCREPANCY':
        if (command.employer_name && !employer) return missing;
        router.replace({ pathname: '/compare', params: {
          employerId: employer?.id ?? '', month: command.period_ref ? diaryMonth(command.period_ref, today) : '', fromVoice: '1',
        } });
        return null;
      case 'UNDO_LAST':
        if (!lastUndoable(data.entries)) return 'voiceNoUndo';
        speak(t('replyConfirmUndo'), language);
        router.replace({ pathname: '/', params: { undo: '1' } });
        return null;
      case 'CANCEL': return 'voiceCancelled';
      case 'UNKNOWN': return 'voiceUnknown';
      default: return 'voiceClarify';
    }
  }

  function again() {
    setFeedback(null);
    void listen.start();
  }

  const ring = (size: number, opacity: number) => ({
    width: size, height: size, borderRadius: size / 2, backgroundColor: `rgba(242,165,22,${opacity})`,
    alignItems: 'center' as const, justifyContent: 'center' as const,
  });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const message = listen.error ?? feedback;

  return <SafeAreaView style={styles.screen}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('close')} onPress={() => { listen.cancel(); router.back(); }} style={styles.round}>
        <X color="#FFFFFF" size={24} />
      </Pressable>
      <View style={styles.pill}>
        <Text style={styles.pillText}>{languageNames[language]} · 0:{String(seconds).padStart(2, '0')} / 0:{MAX_SECONDS}</Text>
      </View>
    </View>

    <View style={styles.center}>
      <Animated.View style={[ring(220, listen.listening ? 0.12 : 0.06), { transform: [{ scale: listen.listening ? scale : 1 }] }]}>
        <View style={ring(168, 0.18)}>
          <Pressable accessibilityRole="button" accessibilityLabel={t(listen.listening ? 'stop' : 'record')} testID="listen"
            onPress={listen.listening ? listen.stop : again} style={styles.mic}>
            {listen.listening ? <Square color={colors.ink} size={40} fill={colors.ink} /> : <Mic color={colors.ink} size={48} strokeWidth={2.2} />}
          </Pressable>
        </View>
      </Animated.View>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Txt variant="title" style={{ color: '#FFFFFF', fontSize: 28 }} accessibilityRole="header">
          {t(listen.listening ? 'listeningTitle' : 'tapToSpeak')}
        </Txt>
        <Txt style={{ color: colors.onPrimarySoft, textAlign: 'center' }}>{t(listen.listening ? 'listeningHint' : 'speakHintShort')}</Txt>
      </View>
      {listen.transcript ? <View accessibilityLiveRegion="polite" style={styles.transcript}>
        <Text style={styles.transcriptText}>{listen.transcript}</Text>
      </View> : null}
      {message && <View accessibilityLiveRegion="assertive" style={[styles.transcript, { backgroundColor: 'rgba(254,243,242,0.95)' }]}>
        <Txt variant="bodyStrong" style={{ color: colors.dangerInk }}>{t(message)}</Txt>
        {(message === 'micSettings' || message === 'speechService') && <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()}
          style={{ marginTop: 10, minHeight: 48, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Txt variant="bodyStrong" style={{ color: '#FFFFFF' }}>{t('openSettings')}</Txt>
        </Pressable>}
      </View>}
    </View>

    <View style={{ gap: 12 }}>
      {listen.listening
        ? <Button label={t('doneSpeaking')} icon={Square} variant="secondary" onPress={listen.stop} />
        : <Button label={t('manualEntry')} icon={PencilLine} variant="secondary" onPress={() => router.replace('/entry')} />}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.primaryDark, padding: 20, justifyContent: 'space-between' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  pill: { minHeight: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)', justifyContent: 'center' },
  pillText: { fontFamily: fonts.semibold, fontSize: 14, color: '#FFFFFF' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24 },
  mic: { width: 116, height: 116, borderRadius: 58, backgroundColor: colors.marigold, alignItems: 'center', justifyContent: 'center' },
  transcript: { alignSelf: 'stretch', padding: 18, borderRadius: radius.card, backgroundColor: 'rgba(255,255,255,0.08)' },
  transcriptText: { fontFamily: fonts.medium, fontSize: 21, lineHeight: 31, color: '#FFFFFF' },
});
