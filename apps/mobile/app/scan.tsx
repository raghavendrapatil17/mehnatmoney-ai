import { useState } from 'react';
import { count } from '@/lib/usage';
import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { Camera, ChevronRight, Image as ImageIcon } from 'lucide-react-native';
import { todayInKolkata } from '@core/demoLedger.ts';
import { formatDay } from '@core/dates.ts';
import { formatMoney } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { paiseToField, readScan, westernDigits, type ScanKind, type ScanLine } from '@core/scan.ts';
import { openEntry } from '@/components/flash';
import { Button, Card, Chip, Choice, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';
import { canReadText, readLines } from '../modules/text-reader';

/**
 * Photo reading (items 4 and 5): the phone reads the photo with ML Kit, on the device. The photo is not uploaded
 * and the copy the picker made is deleted after reading. Each line found only fills a form to check and confirm.
 */
export default function Scan() {
  const { language } = useLanguage();
  const [kind, setKind] = useState<ScanKind>('bill');
  const [reading, setReading] = useState(false);
  const [found, setFound] = useState<ScanLine[] | null>(null);
  const [allText, setAllText] = useState<string[]>([]);
  const [showText, setShowText] = useState(false);
  const [failed, setFailed] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const today = todayInKolkata();
  const money = (paise: number) => formatMoney(paise, language);

  async function pick(camera: boolean) {
    setFailed(false);
    setCameraOff(false);
    setFound(null);
    setAllText([]);
    setShowText(false);
    const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : { granted: true };
    if (!permission.granted) return setCameraOff(true);
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets[0]) return;
    const uri = result.assets[0].uri;
    setReading(true);
    try {
      // Hindi and Marathi registers are often in Devanagari; that reader also reads English letters and digits.
      const script = language === 'hi' || language === 'mr' ? 'devanagari' : 'latin';
      const lines = await readLines(uri, script);
      setAllText(lines.map((line) => line.trim()).filter(Boolean));
      setFound(readScan(lines, kind, today));
      count('photo_read');
    } catch {
      setFailed(true);
    } finally {
      setReading(false);
      if (uri.startsWith(Paths.cache.uri)) {
        try {
          new File(uri).delete();
        } catch {
          // Already gone; the cache is cleared by the system anyway.
        }
      }
    }
  }

  function use(line: ScanLine) {
    const amount = paiseToField(line.amount);
    const day = line.day ?? undefined;
    if (kind === 'bill') {
      router.push({ pathname: '/spend', params: { prefill: JSON.stringify({ amount, category: line.category ?? '', day: day ?? today }) } });
    } else openEntry({ kind: kind === 'slip' ? 'payment' : 'work', attendance: 'full', amount, day });
  }

  return <Screen edges={['top', 'bottom']} bottomSpace={32}>
    <TopBar title={t('scanPhoto')} onBack={() => router.back()} />
    <Txt variant="small">{t('scanIntro')}</Txt>
    {!canReadText ? <Notice tone="marigold"><Txt>{t('scanWeb')}</Txt></Notice> : <>
      <Choice label={t('scanPhoto')} columns={3} value={kind} onChange={(value) => { setKind(value); setFound(null); }}
        options={[{ value: 'bill', label: t('scanBill') }, { value: 'register', label: t('scanRegister') }, { value: 'slip', label: t('scanSlip') }]} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button stacked icon={Camera} label={t('takePhoto')} style={{ flex: 1 }} disabled={reading} onPress={() => void pick(true)} />
        <Button stacked variant="quick" icon={ImageIcon} label={t('choosePhoto')} style={{ flex: 1 }} disabled={reading} onPress={() => void pick(false)} />
      </View>
    </>}
    {reading && <Notice tone="grey"><Txt>{t('scanReading')}</Txt></Notice>}
    {cameraOff && <Notice tone="red"><Txt>{t('cameraSettings')}</Txt>
      <Button variant="secondary" label={t('openSettings')} onPress={() => void Linking.openSettings()} /></Notice>}
    {failed && <Notice tone="red"><Txt>{t('scanNothing')}</Txt></Notice>}
    {found && !found.length && <Notice tone="marigold"><Txt>{t('scanNothing')}</Txt></Notice>}
    {found && found.length > 0 && <Card>
      <Txt variant="bodyStrong">{t('scanFound', { count: found.length })}</Txt>
      <Txt variant="small">{t('scanPick')}</Txt>
      {found.map((line, index) => <Pressable key={index} accessibilityRole="button" onPress={() => use(line)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderTopWidth: index ? 1 : 0, borderTopColor: colors.line }}>
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong">{money(line.amount)}{line.category ? ' · ' + t('cat_' + line.category) : ''}</Txt>
          <Txt variant="small" numberOfLines={1}>{line.day ? formatDay(line.day, language, today) : t('date') + ' ?'} · {line.text}</Txt>
        </View>
        <ChevronRight color={colors.muted} size={20} />
      </Pressable>)}
    </Card>}
    {allText.length > 0 && (showText ? <Card>
      <Txt variant="bodyStrong">{t('scanAllText')}</Txt>
      {/* Every line the phone read, so the worker can see where each suggestion came from. */}
      {allText.map((line, index) => {
        const used = found?.some((item) => item.text.trim() === westernDigits(line).trim());
        return <View key={index} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8,
          backgroundColor: used ? colors.primarySoft : 'transparent' }}>
          <Txt style={{ flex: 1, color: used ? colors.primary : colors.inkSoft }}>{line}</Txt>
          {used && <Chip label={t('scanUsed')} />}
        </View>;
      })}
    </Card> : <Button variant="ghost" label={t('scanAllText')} onPress={() => setShowText(true)} />)}
  </Screen>;
}
