import { useState } from 'react';
import { count } from '@/lib/usage';
import { Linking, Pressable, Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { CalendarDays, ChevronLeft, ChevronRight, Image as ImageIcon, Share2, Wallet } from 'lucide-react-native';
import { useRef, type ComponentRef } from 'react';
import { captureRef } from 'react-native-view-shot';
import { shareCard } from '@core/insights.ts';
import { ShareCardView } from '@/components/share-card';
import * as Sharing from 'expo-sharing';
import { Logo } from '@/components/logo';
import { useSnackbar } from '@/components/snackbar';
import { spendingSummary } from '@core/money.ts';
import { categoryStyle } from '@/components/categories';
import { t } from '@core/i18n.ts';
import { monthSummary, periodSummary, todayInKolkata } from '@core/demoLedger.ts';
import { formatMoney, formatMonth, shiftMonth } from '@core/format.ts';
import { summaryText, whatsappLink } from '@core/share.ts';
import { Avatar, Button, Card, Notice, Screen, Stat, TopBar, Txt } from '@/components/ui';
import { useDiary } from '@/state/diary';
import { useLanguage } from '@/state/language';
import { colors, radius } from '@/theme';

/** P1 monthly summary: earned against received, per employer, with the employer's statement, and a share. */
export default function Summary() {
  const { data } = useDiary();
  const { language } = useLanguage();
  const current = todayInKolkata().slice(0, 7);
  // Open on the latest month with entries, so the demo's October sample shows straight away.
  const latest = data?.entries.filter((entry) => !entry.voided && entry.day.slice(0, 7) <= current)
    .reduce((max, entry) => entry.day.slice(0, 7) > max ? entry.day.slice(0, 7) : max, '') || current;
  const [month, setMonth] = useState(latest);
  const card = useRef<ComponentRef<typeof View>>(null);
  const snackbar = useSnackbar();
  if (!data) return <Screen><Txt>{t('loading')}</Txt></Screen>;

  const money = (paise: number) => formatMoney(paise, language);
  const summary = monthSummary(data.entries, data.employers, month);
  const paid = summary.total.received + summary.total.advances;
  const share = Math.min(100, summary.total.earned ? Math.round((paid * 100) / summary.total.earned) : 0);
  const text = summaryText(language, month, summary, data.employers, data.balances);
  const spending = spendingSummary(data.entries, month);
  const spendingCard = <Card>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Wallet color={colors.brand} size={22} /><Txt variant="heading">{t('spendingThisMonth')}</Txt>
      </View>
      <Txt variant="amountM">{money(spending.total)}</Txt>
    </View>
    {spending.total === 0 ? <Txt variant="small">{t('noSpending')}</Txt> : spending.byCategory.map(([category, amount]) => {
      const style = categoryStyle[category];
      return <View key={category} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: style.bg, alignItems: 'center', justifyContent: 'center' }}>
          <style.icon color={style.fg} size={18} /></View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt variant="bodyStrong">{t('cat_' + category)}</Txt><Txt variant="bodyStrong">{money(amount)}</Txt>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.ground, overflow: 'hidden' }}>
            <View style={{ height: '100%', borderRadius: 4, backgroundColor: style.bar, width: `${Math.max(4, Math.round(amount * 100 / spending.total))}%` }} />
          </View>
        </View>
      </View>;
    })}
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button stacked variant="quick" icon={Wallet} label={t('spendButton')} style={{ flex: 1 }} onPress={() => router.push('/spend')} />
      <Button stacked variant="quick" icon={CalendarDays} label={t('calendar')} style={{ flex: 1 }} onPress={() => router.push('/calendar')} />
    </View>
  </Card>;

  /** The summary card as a picture, shared to WhatsApp (or any app the worker picks). Falls back to the text. */
  async function sendPicture() {
    try {
      const uri = await captureRef(card as unknown as Parameters<typeof captureRef>[0], { format: 'png', quality: 1 });
      if (!await Sharing.isAvailableAsync()) throw new Error('sharing unavailable');
      count('picture_shared');
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: t('shareTitle', { month: formatMonth(month, language) }) });
    } catch {
      snackbar.show(t('shareImageFailed'));
      await send();
    }
  }

  async function send() {
    try {
      await Share.share({ message: text });
    } catch {
      await Linking.openURL(whatsappLink(text)).catch(() => undefined);
    }
  }

  return <Screen>
    <TopBar title={t('summaryNav')} right={<View style={styles.switcher}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('previousMonth')} onPress={() => setMonth(shiftMonth(month, -1))} style={styles.arrow}>
        <ChevronLeft color={colors.ink} size={22} />
      </Pressable>
      <Txt variant="bodyStrong" style={{ minWidth: 104, textAlign: 'center' }}>{formatMonth(month, language)}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={t('nextMonth')} disabled={month >= current}
        onPress={() => setMonth(shiftMonth(month, 1))} style={[styles.arrow, month >= current && { opacity: 0.3 }]}>
        <ChevronRight color={colors.ink} size={22} />
      </Pressable>
    </View>} />

    <View style={{ gap: 10, backgroundColor: colors.ground }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Logo size={32} /><Txt variant="bodyStrong" style={{ color: colors.primary, flex: 1 }}>{t('brand')}</Txt>
      <Txt variant="bodyStrong">{formatMonth(month, language)}</Txt>
    </View>
    <View style={styles.hero}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <Txt variant="label" style={{ color: colors.onPrimarySoft, fontSize: 15 }}>{t('totalEarned')}</Txt>
          <Txt variant="amount" style={{ color: '#FFFFFF', fontSize: 40, lineHeight: 46 }}>{money(summary.total.earned)}</Txt>
        </View>
        <Txt variant="small" style={{ color: colors.onPrimarySoft }}>{t('daysCount', { count: summary.total.days })}</Txt>
      </View>
      <View accessibilityElementsHidden style={styles.track}><View style={[styles.fill, { width: `${share}%` }]} /></View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt style={{ color: '#FFFFFF' }}>{money(paid)} {t('received')}</Txt>
        <Txt style={{ color: '#FFFFFF' }}>{money(Math.max(summary.total.expected - paid, 0))} {t('pendingShort')}</Txt>
      </View>
    </View>
    </View>

    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Stat label={t('advances')} value={money(summary.total.advances)} style={styles.tile} />
      <Stat label={t('deductions')} value={money(summary.total.deducted)} style={styles.tile} />
      <Stat label={t('employers')} value={String(summary.rows.length)} style={styles.tile} />
    </View>

    {spendingCard}

    {summary.rows.length === 0 && <Card><Txt>{t('noActivity')}</Txt></Card>}
    {summary.rows.map((row) => {
      const employer = data.employers.find((item) => item.id === row.employerId);
      if (!employer) return null;
      const stated = periodSummary(data.entries, month, row.employerId).stated;
      const gap = stated === null ? 0 : row.expected - stated;
      return <Card key={row.employerId}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={employer.name} size={40} />
          <Txt variant="heading" style={{ flex: 1 }}>{employer.name}</Txt>
          <Txt variant="small">{t('daysCount', { count: row.days })} · {money(row.earned)}</Txt>
        </View>
        {stated !== null && <Notice tone={gap > 0 ? 'marigold' : 'settled'}>
          <Txt variant="small" style={{ color: gap > 0 ? colors.onMarigoldSoft : '#05603A' }}>{t('statedByEmployer', { amount: money(stated) })}</Txt>
          <Txt variant="bodyStrong" style={{ color: gap > 0 ? colors.onMarigoldSoft : '#05603A' }}>
            {gap === 0 ? t('noDifference') : t(gap > 0 ? 'shortfall' : 'higher') + ' ' + money(Math.abs(gap))}
          </Txt>
        </Notice>}
        <Pressable accessibilityRole="link" hitSlop={8}
          onPress={() => router.push({ pathname: '/compare', params: { employerId: row.employerId, month } })}>
          <Txt variant="bodyStrong" style={{ color: colors.primary }}>{t('fullCompare')}</Txt>
        </Pressable>
      </Card>;
    })}

    {/* The picture that is shared, shown as a preview and captured on Share. */}
    <ShareCardView ref={card} card={shareCard(data, month, language, todayInKolkata())} />
    <Button label={t('shareImage')} icon={ImageIcon} variant="whatsapp" onPress={() => void sendPicture()} />
    <Button label={t('share')} icon={Share2} variant="secondary" onPress={() => void send()} />
  </Screen>;
}

const styles = StyleSheet.create({
  switcher: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 24, padding: 2 },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  hero: { backgroundColor: colors.primary, borderRadius: radius.hero, padding: 18, gap: 12 },
  track: { height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  fill: { height: 12, backgroundColor: colors.marigold },
  tile: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
});
