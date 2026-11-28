import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { CircleCheck, Volume2, X } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import type { EntryFormKind } from '@core/voiceEntry.ts';
import type { Attendance } from '@core/demoLedger.ts';
import { speak } from '@/lib/speech';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors } from '@/theme';
import { Notice, Txt } from './ui';

/** The notice and spoken reply from the last action, with a button to hear the reply again. */
export function FlashBanner() {
  const { flash, setFlash } = useDiary();
  const { language } = useLanguage();
  if (!flash) return null;
  return <Notice tone="settled" icon={CircleCheck}>
    {flash.notice && <Txt variant="bodyStrong" style={{ color: '#05603A' }}>{t(flash.notice)}</Txt>}
    {flash.reply && <Txt style={{ color: colors.ink }}>{flash.reply}</Txt>}
    <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
      {flash.reply && <Pressable accessibilityRole="button" hitSlop={10} onPress={() => speak(flash.reply!, language)}
        style={{ flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 32 }}>
        <Volume2 color={colors.primary} size={18} /><Txt variant="label" style={{ color: colors.primary }}>{t('read')}</Txt>
      </Pressable>}
      <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setFlash(null)}
        style={{ flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 32 }}>
        <X color={colors.muted} size={18} /><Txt variant="label">{t('dismiss')}</Txt>
      </Pressable>
    </View>
  </Notice>;
}

export type Prefill = { kind?: EntryFormKind; employerId?: string; attendance?: Attendance; amount?: string; overtime?: string };

/** Opens the entry form with some fields filled in; it is still reviewed and confirmed. */
export function openEntry(prefill: Prefill = {}) {
  router.push({ pathname: '/entry', params: { prefill: JSON.stringify(prefill) } });
}
