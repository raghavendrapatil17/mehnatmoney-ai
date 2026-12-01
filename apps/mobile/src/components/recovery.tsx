// Item 7: a recovery code brings the same diary back on a new phone. Shown once, never stored by the app.
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { KeyRound } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { Button, Card, Notice, Txt } from '@/components/ui';
import { useSnackbar } from '@/components/snackbar';
import { useDiary } from '@/state/diary';
import { colors, fonts } from '@/theme';
import { showRecoveryCode } from '../../../../supabase/functions/_shared/recovery.ts';

export function RecoveryEnter({ warning }: { warning?: boolean }) {
  const { recover, busy } = useDiary();
  const snackbar = useSnackbar();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  if (!open) return <Button variant="ghost" icon={KeyRound} label={t('recoveryHave')} onPress={() => setOpen(true)} />;

  async function submit() {
    setProblem(null);
    const result = await recover(code);
    if (result === 'ok') {
      snackbar.show(t('recoveryDone'));
      router.replace('/');
    } else setProblem(t(result === 'wrong' ? 'recoveryWrong' : result === 'pending' ? 'recoveryPending' : 'connectFailed'));
  }

  return <Card>
    {warning && <Notice tone="marigold"><Txt>{t('recoveryClosesThis')}</Txt></Notice>}
    <Txt variant="bodyStrong">{t('recoveryEnter')}</Txt>
    <TextInput accessibilityLabel={t('recoveryEnter')} autoCapitalize="characters" autoCorrect={false} autoComplete="off"
      placeholder="XXXX-XXXX-XXXX-XXXX" placeholderTextColor={colors.muted} value={code} onChangeText={setCode}
      style={{ minHeight: 60, borderWidth: 2, borderColor: colors.lineStrong, borderRadius: 14, paddingHorizontal: 14,
        fontFamily: fonts.bold, fontSize: 20, letterSpacing: 2, color: colors.ink, backgroundColor: colors.card }} />
    {problem && <Notice tone="red"><Txt>{problem}</Txt></Notice>}
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setOpen(false)} />
      <Button label={t('recoveryOpen')} style={{ flex: 2 }} disabled={busy || code.replace(/[\s-]/g, '').length < 16} onPress={() => void submit()} />
    </View>
  </Card>;
}

export function RecoveryMake() {
  const { mode, makeRecovery } = useDiary();
  const [code, setCode] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [made, setMade] = useState(false);
  return <Card>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <KeyRound color={colors.primary} size={22} /><Txt variant="heading" accessibilityRole="header">{t('recoveryTitle')}</Txt>
    </View>
    <Txt>{t('recoveryNote')}</Txt>
    {mode !== 'connected' ? <Txt variant="small">{t('recoveryNeedsDiary')}</Txt>
      : code ? <>
        <Txt variant="bodyStrong">{t('recoveryShown')}</Txt>
        <View style={{ borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primarySoft, borderRadius: 14, padding: 16 }}>
          <Txt variant="amountM" style={{ textAlign: 'center', letterSpacing: 1 }}>{showRecoveryCode(code)}</Txt>
        </View>
        <Button label={t('recoveryWritten')} onPress={() => { setCode(null); setMade(true); }} />
      </> : <>
        {failed && <Notice tone="red"><Txt>{t('recoveryFailed')}</Txt></Notice>}
        <Button variant={made ? 'secondary' : 'primary'} icon={KeyRound} label={t(working ? 'loading' : made ? 'recoveryRemake' : 'recoveryMake')}
          disabled={working} onPress={() => {
            setWorking(true);
            setFailed(false);
            void makeRecovery().then((next) => {
              if (next) setCode(next);
              else setFailed(true);
            }).finally(() => setWorking(false));
          }} />
        <Txt variant="small">{t('recoveryReplaces')}</Txt>
      </>}
  </Card>;
}
