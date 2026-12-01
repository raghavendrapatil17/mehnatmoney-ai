import { useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useDiary } from '@/app/diary';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useSnackbar } from '@/components/Snackbar';
import { showRecoveryCode } from '../../supabase/functions/_shared/recovery';
import { t } from '@/locales/i18n';

/** Item 7: type a recovery code to open the same diary on this device. */
export function RecoveryEnter({ warning }: { warning?: boolean }) {
  const { recover, busy } = useDiary();
  const navigate = useNavigate();
  const snackbar = useSnackbar();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  if (!open) return <Button variant="ghost" className="text-primary" onClick={() => setOpen(true)}><KeyRound />{t('recoveryHave')}</Button>;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem(null);
    const result = await recover(code);
    if (result === 'ok') {
      snackbar.show(t('recoveryDone'));
      navigate('/');
    } else setProblem(t(result === 'wrong' ? 'recoveryWrong' : result === 'pending' ? 'recoveryPending' : 'connectFailed'));
  }

  return <form className="flex flex-col gap-3 rounded-2xl border bg-card p-4" onSubmit={(event) => void submit(event)} noValidate>
    {warning && <p className="m-0 rounded-xl bg-marigold-soft p-3 text-sm font-semibold text-on-marigold-soft">{t('recoveryClosesThis')}</p>}
    <Label>{t('recoveryEnter')}
      <Input autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={(event) => setCode(event.target.value)}
        className="tabular text-xl font-bold tracking-widest uppercase" placeholder="XXXX-XXXX-XXXX-XXXX" />
    </Label>
    {problem && <Alert variant="destructive">{problem}</Alert>}
    <div className="grid grid-cols-[1fr_2fr] gap-2">
      <Button type="button" variant="outline" onClick={() => setOpen(false)}>{t('cancel')}</Button>
      <Button type="submit" disabled={busy || code.replace(/[\s-]/g, '').length < 16}>{t('recoveryOpen')}</Button>
    </div>
  </form>;
}

/** Item 7: make (or replace) this diary's recovery code. The code is shown once and never stored by the app. */
export function RecoveryMake() {
  const { mode, makeRecovery } = useDiary();
  const [code, setCode] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [made, setMade] = useState(false);
  return <Card>
    <div className="flex items-center gap-2"><KeyRound aria-hidden="true" className="size-6 text-primary" />
      <span className="text-lg font-bold">{t('recoveryTitle')}</span></div>
    <p className="m-0 text-[15px] leading-relaxed">{t('recoveryNote')}</p>
    {mode !== 'connected' ? <p className="m-0 text-sm text-muted-foreground">{t('recoveryNeedsDiary')}</p>
      : code ? <>
        <p className="m-0 font-semibold">{t('recoveryShown')}</p>
        <p className="tabular m-0 rounded-xl border-2 border-primary bg-secondary p-4 text-center text-2xl font-bold tracking-wider break-all select-all">
          {showRecoveryCode(code)}</p>
        <Button onClick={() => { setCode(null); setMade(true); }}>{t('recoveryWritten')}</Button>
      </> : <>
        {failed && <Alert variant="destructive">{t('recoveryFailed')}</Alert>}
        <Button variant={made ? 'outline' : 'default'} disabled={working} onClick={() => {
          setWorking(true);
          setFailed(false);
          void makeRecovery().then((next) => {
            if (next) setCode(next);
            else setFailed(true);
          }).finally(() => setWorking(false));
        }}><KeyRound />{t(made ? 'recoveryRemake' : 'recoveryMake')}</Button>
        <p className="m-0 text-sm text-muted-foreground">{t('recoveryReplaces')}</p>
      </>}
  </Card>;
}
