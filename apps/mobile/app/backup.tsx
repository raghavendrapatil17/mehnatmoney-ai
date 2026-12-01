import { useState } from 'react';
import { router } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { DatabaseBackup, Upload } from 'lucide-react-native';
import { backupPayload, openBackup, sealBackup, validBackupCode, type Aes } from '@core/backup.ts';
import { todayInKolkata } from '@core/demoLedger.ts';
import { loadCrew } from '@core/diaryApi.ts';
import { t } from '@core/i18n.ts';
import { Button, Card, Field, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';

/** AES-256-GCM from expo-crypto; the file layout (nonce, ciphertext, 16-byte tag) matches the web app's. */
const phoneAes: Aes = {
  seal: async (key, iv, plain) => {
    const sealed = await Crypto.aesEncryptAsync(plain, await Crypto.AESEncryptionKey.import(key), { nonce: { bytes: iv }, tagLength: 16 });
    return sealed.ciphertext({ includeTag: true, encoding: 'bytes' });
  },
  open: async (key, iv, data) => {
    const sealed = Crypto.AESSealedData.fromParts(iv, data, 16);
    return Crypto.aesDecryptAsync(sealed, await Crypto.AESEncryptionKey.import(key), { output: 'bytes' });
  },
};
const random = (size: number) => Crypto.getRandomBytes(size);
// Let the "working" message draw before the key is worked out (it takes a few seconds on purpose).
const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 60));

/** Backup file (item 14): encrypted with the worker's own code, shared wherever they like, and restored from it. */
export default function Backup() {
  const { mode, data, busy, restore } = useDiary();
  const [code, setCode] = useState('');
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const codeOk = validBackupCode(code);

  async function make() {
    if (!codeOk || !data) return;
    setWorking(true);
    setProblem(null);
    setDone(null);
    await nextFrame();
    try {
      const crew = mode === 'connected' ? await loadCrew() : { members: [], entries: [] };
      const today = todayInKolkata();
      const text = await sealBackup(backupPayload(data, crew, today), code, phoneAes, random);
      const file = new File(Paths.cache, `mehnatmoney-backup-${today}.mmbackup`);
      if (file.exists) file.delete();
      file.create();
      file.write(text);
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: t('backupReady') });
      setDone(t('backupReady'));
    } catch {
      setProblem(t('storageFailed'));
    } finally {
      setWorking(false);
    }
  }

  async function restoreFromFile() {
    if (!codeOk) return;
    setProblem(null);
    setDone(null);
    const picked = await File.pickFileAsync().catch(() => null);
    if (!picked || picked.canceled) return;
    setWorking(true);
    await nextFrame();
    try {
      const payload = await openBackup(await picked.result.text(), code, phoneAes);
      const counts = await restore(payload);
      if (!counts) setProblem(t('storageFailed'));
      else setDone(t('restoreDone', counts));
    } catch {
      setProblem(t('restoreFailed'));
    } finally {
      setWorking(false);
    }
  }

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('backup')} onBack={() => router.back()} />
    <Txt variant="small">{t('backupNote')}</Txt>
    <Card>
      <Field label={t('backupCode')} hint={t('backupCodeHint')} keyboardType="number-pad" maxLength={12} secureTextEntry={false}
        autoComplete="off" value={code} onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 12))} />
    </Card>
    {problem && <Notice tone="red"><Txt>{problem}</Txt></Notice>}
    {done && <Notice tone="settled"><Txt>{done}</Txt></Notice>}
    {working && <Notice tone="grey"><Txt>{t('loading')}</Txt></Notice>}
    <Button icon={DatabaseBackup} label={t('makeBackup')} disabled={!codeOk || working || busy || !data} onPress={() => void make()} />
    <Button variant="secondary" icon={Upload} label={t('restoreBackup')} disabled={!codeOk || working || busy} onPress={() => void restoreFromFile()} />
  </Screen>;
}
