import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Trash2, UserPlus } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { todayInKolkata } from '@core/demoLedger.ts';
import type { Language } from '@core/format.ts';
import { diaryMonth } from '../../../../supabase/functions/_shared/diaryDates.ts';
import { FlashBanner } from '@/components/flash';
import { Button, Card, Notice, Screen, TopBar, Txt } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, fonts, radius } from '@/theme';

/** PRD screen 7: language, sample data, and Delete my data (R12). */
export default function Settings() {
  const { mode, data, busy, leave, addSample, clearDemo, deleteEverything, setFlash } = useDiary();
  const { language, setLanguage } = useLanguage();
  const [confirming, setConfirming] = useState(false);
  const sampleName = t('sampleEmployerName');
  const hasSample = data?.employers.some((employer) => employer.name === sampleName) ?? false;
  const connected = mode === 'connected';

  async function erase() {
    if (connected) {
      if (await deleteEverything()) {
        setFlash({ notice: 'accountDeleted' });
        router.replace('/consent');
      }
      return;
    }
    if (await clearDemo()) {
      setConfirming(false);
      setFlash({ notice: 'deleted' });
    }
  }

  async function seed() {
    if (await addSample(sampleName, diaryMonth('last_month', todayInKolkata()))) {
      setFlash({ notice: 'sampleAdded' });
      router.push('/summary');
    }
  }

  return <Screen>
    <TopBar title={t('settings')} />
    <FlashBanner />
    <Card>
      <Txt variant="heading">{t('language')}</Txt>
      <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">
        {(['hi', 'en'] as Language[]).map((item) => <Pressable key={item} accessibilityRole="radio" accessibilityState={{ selected: language === item }}
          onPress={() => setLanguage(item)} style={{
            flex: 1, minHeight: 56, borderRadius: radius.control, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
            borderColor: language === item ? colors.primary : colors.lineStrong, backgroundColor: language === item ? colors.primarySoft : colors.card,
          }}>
          <Txt style={{ fontFamily: fonts.bold, fontSize: 18, color: language === item ? colors.primary : colors.ink }}>{item === 'hi' ? 'हिन्दी' : 'English'}</Txt>
        </Pressable>)}
      </View>
      <Txt variant="small">{t(connected ? 'connectedNotice' : 'privacy')}</Txt>
      {!connected && supabase && <Button label={t('startDiaryShort')} variant="secondary" onPress={() => { leave(); router.replace('/consent'); }} />}
    </Card>

    {connected && !hasSample && <Card>
      <Txt variant="heading">{t('addSample')}</Txt>
      <Txt variant="small">{t('sampleNote')}</Txt>
      <Button label={t(busy ? 'connecting' : 'addSample')} icon={UserPlus} variant="quick" disabled={busy} onPress={() => void seed()} />
    </Card>}

    <Card style={{ borderColor: '#F3C5C0' }}>
      <Txt variant="heading">{t(connected ? 'deleteAccount' : 'clear')}</Txt>
      {!confirming ? <Button label={t(connected ? 'deleteAccount' : 'clear')} icon={Trash2} variant="danger" disabled={busy}
        onPress={() => setConfirming(true)} /> : <>
        <Notice tone="red"><Txt style={{ color: colors.dangerInk }}>{t(connected ? 'confirmDeleteAccount' : 'confirmClear')}</Txt></Notice>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setConfirming(false)} />
          <Button label={t(connected ? 'deleteAccount' : 'clear')} variant="danger" style={{ flex: 2 }} disabled={busy} onPress={() => void erase()} />
        </View>
      </>}
    </Card>
  </Screen>;
}
