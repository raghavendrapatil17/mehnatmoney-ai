// Settings → Language and voice: pick the reply voice for this language (or Automatic), hear it, choose a slower
// speed, and open the phone's text-to-speech settings to download more free voices.
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { Check, Download, Volume2 } from 'lucide-react-native';
import type { Language } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { Button, Card, Choice, Notice, Txt } from '@/components/ui';
import { chooseVoice, previewVoice, setSpeechSlow, speechSlow, voiceChoices } from '@/lib/speech';
import { colors } from '@/theme';

type Item = Awaited<ReturnType<typeof voiceChoices>>['voices'][number];

export function VoiceChoice({ language }: { language: Language }) {
  const [items, setItems] = useState<Item[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [slow, setSlow] = useState(speechSlow());
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void voiceChoices(language).then((result) => {
      setItems(result.voices);
      setChosen(result.chosen);
      setLoaded(true);
    });
  }, [language]);

  const pick = (id: string | null) => {
    setChosen(id);
    void chooseVoice(language, id);
    previewVoice(t('voiceSample'), language, id);
  };
  const label = (item: Item) => t('voiceNumber', { n: item.number })
    + (item.gender ? ' · ' + t(item.gender === 'male' ? 'voiceMale' : 'voiceFemale') : '')
    + ' · ' + t(item.offline ? 'voiceOffline' : 'voiceOnline');

  const row = (id: string | null, text: string) => {
    const on = chosen === id;
    return <View key={id ?? 'auto'} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => pick(id)}
        style={{ flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 2,
          borderColor: on ? colors.primary : colors.lineStrong, backgroundColor: on ? colors.primarySoft : colors.card }}>
        {on ? <Check color={colors.primary} size={20} strokeWidth={2.6} /> : <View style={{ width: 20 }} />}
        <Txt variant="bodyStrong" style={{ flex: 1, color: on ? colors.primary : colors.ink }}>{text}</Txt>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('voicePreview') + ': ' + text} hitSlop={6}
        onPress={() => previewVoice(t('voiceSample'), language, id)}
        style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Volume2 color={colors.primary} size={22} />
      </Pressable>
    </View>;
  };

  return <Card>
    <Txt variant="heading">{t('replyVoice')}</Txt>
    {row(null, t('voiceAuto'))}
    {items.map((item) => row(item.id, label(item)))}
    {loaded && !items.length && <Notice tone="marigold"><Txt>{t('noVoices')}</Txt></Notice>}
    <Choice label={t('speechSpeed')} value={slow ? 'slow' : 'normal'} onChange={(value) => {
      setSlow(value === 'slow');
      void setSpeechSlow(value === 'slow').then(() => previewVoice(t('voiceSample'), language, chosen));
    }} options={[{ value: 'slow', label: t('speedSlow') }, { value: 'normal', label: t('speedNormal') }]} />
    {Platform.OS === 'android' && <>
      <Button variant="secondary" icon={Download} label={t('moreVoices')}
        onPress={() => void Linking.sendIntent('com.android.settings.TTS_SETTINGS').catch(() => Linking.openSettings())} />
      <Txt variant="small">{t('moreVoicesNote')}</Txt>
    </>}
  </Card>;
}
