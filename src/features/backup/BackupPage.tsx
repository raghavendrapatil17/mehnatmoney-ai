import { useRef, useState } from 'react';
import { DatabaseBackup, Download, Upload } from 'lucide-react';
import { useDiary } from '@/app/diary';
import { useSnackbar } from '@/components/Snackbar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { backupPayload, openBackup, sealBackup, validBackupCode, type Aes } from '@core/backup';
import { todayInKolkata } from '@core/demoLedger';
import { loadCrew } from '@/lib/supabaseDiary';
import { t } from '@/locales/i18n';

/** AES-256-GCM from the browser (WebCrypto); the file layout matches the Android app's. */
export const webAes: Aes = {
  seal: async (key, iv, plain) => new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource },
    await crypto.subtle.importKey('raw', key as BufferSource, 'AES-GCM', false, ['encrypt']), plain as BufferSource)),
  open: async (key, iv, data) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource },
    await crypto.subtle.importKey('raw', key as BufferSource, 'AES-GCM', false, ['decrypt']), data as BufferSource)),
};
const random = (size: number) => crypto.getRandomValues(new Uint8Array(size));

/** Backup file (item 14): encrypted with the worker's own code, saved wherever they like, and restored from it. */
export function BackupPage() {
  const { mode, data, busy, restore } = useDiary();
  const snackbar = useSnackbar();
  const [code, setCode] = useState('');
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  if (!data) return <p>{t('loading')}</p>;
  const codeOk = validBackupCode(code);

  async function make() {
    if (!codeOk || !data) return setProblem(t('backupCode'));
    setWorking(true);
    setProblem(null);
    try {
      const crew = mode === 'connected' ? await loadCrew() : { members: [], entries: [] };
      const today = todayInKolkata();
      const file = await sealBackup(backupPayload(data, crew, today), code, webAes, random);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([file], { type: 'application/json' }));
      link.download = `mehnatmoney-backup-${today}.mmbackup`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      snackbar.show(t('backupReady'));
    } catch {
      setProblem(t('storageFailed'));
    } finally {
      setWorking(false);
    }
  }

  async function restoreFrom(file: File) {
    if (!codeOk) return setProblem(t('backupCode'));
    setWorking(true);
    setProblem(null);
    setDone(null);
    try {
      const payload = await openBackup(await file.text(), code, webAes);
      const counts = await restore(payload);
      if (!counts) setProblem(t('storageFailed'));
      else setDone(t('restoreDone', counts));
    } catch {
      setProblem(t('restoreFailed'));
    } finally {
      setWorking(false);
    }
  }

  return <section aria-labelledby="backup-title" className="flex flex-col gap-4">
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand"><DatabaseBackup className="size-6" /></span>
      <div>
        <h1 id="backup-title" className="m-0 text-2xl font-bold">{t('backup')}</h1>
        <p className="m-0 text-sm text-muted-foreground">{t('backupNote')}</p>
      </div>
    </div>
    <Card>
      <Label>{t('backupCode')}
        <Input inputMode="numeric" autoComplete="off" maxLength={12} className="tabular text-2xl font-bold tracking-widest" value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 12))} />
      </Label>
      <p className="m-0 text-sm text-muted-foreground">{t('backupCodeHint')}</p>
    </Card>
    {problem && <Alert variant="destructive">{problem}</Alert>}
    {done && <Alert>{done}</Alert>}
    <Button size="lg" disabled={!codeOk || working || busy} onClick={() => void make()}><Download />{t('makeBackup')}</Button>
    <Button size="lg" variant="outline" disabled={!codeOk || working || busy} onClick={() => fileInput.current?.click()}><Upload />{t('restoreBackup')}</Button>
    <input ref={fileInput} type="file" accept=".mmbackup,application/json" className="hidden" aria-hidden="true" tabIndex={-1}
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void restoreFrom(file);
      }} />
    {working && <p className="m-0 text-center text-muted-foreground">{t('loading')}</p>}
  </section>;
}
