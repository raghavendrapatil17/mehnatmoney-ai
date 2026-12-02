// The monthly share picture, shown as a preview above the Share buttons and captured as an image (same content as the web
// canvas, from the shared core): header, the green total panel, three tiles, one row per employer, footer.
import type { ComponentRef, Ref } from 'react';
import { Text, View } from 'react-native';
import type { ShareCard } from '@core/insights.ts';
import { Logo } from '@/components/logo';
import { colors, fonts } from '@/theme';

const T = ({ children, size, weight = 'bold', color = colors.ink, align, lines }: {
  children: string; size: number; weight?: 'bold' | 'medium'; color?: string; align?: 'right' | 'center'; lines?: number;
}) => <Text numberOfLines={lines} style={{ fontFamily: weight === 'bold' ? fonts.bold : fonts.medium, fontSize: size, lineHeight: size * 1.3, color, textAlign: align }}>{children}</Text>;

export function ShareCardView({ card, ref }: { card: ShareCard; ref: Ref<ComponentRef<typeof View>> }) {
  return <View ref={ref} collapsable={false} style={{ padding: 16, gap: 12, backgroundColor: colors.ground, borderRadius: 20, borderWidth: 1, borderColor: colors.line }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Logo size={36} />
      <View style={{ flex: 1 }}>
        <T size={15} color={colors.primary} lines={1}>{card.brand}</T>
        {card.worker ? <T size={12} weight="medium" color={colors.inkSoft} lines={1}>{card.worker}</T> : null}
      </View>
      <T size={14}>{card.month}</T>
    </View>
    <View style={{ backgroundColor: colors.primary, borderRadius: 18, padding: 16, gap: 8 }}>
      <T size={13} weight="medium" color={colors.onPrimarySoft}>{card.headline}</T>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <T size={36} color="#FFFFFF">{card.amount}</T>
        <T size={12} weight="medium" color={colors.onPrimarySoft}>{card.days}</T>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${card.progress}%`, backgroundColor: colors.marigold, borderRadius: 4 }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={13} color="#FFFFFF">{card.received}</T>
        <T size={13} color="#FFFFFF">{card.pending}</T>
      </View>
    </View>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {card.tiles.map((tile) => <View key={tile.label} style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 10, gap: 2 }}>
        <T size={10} weight="medium" color={colors.muted} lines={1}>{tile.label}</T>
        <T size={14} lines={1}>{tile.value}</T>
      </View>)}
    </View>
    {card.rows.length > 0 && <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14, paddingHorizontal: 12 }}>
      {card.rows.map((row, index) => <View key={row.name + index} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10,
        borderTopWidth: index ? 1 : 0, borderTopColor: colors.line }}>
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <T size={13} color={colors.primary}>{Array.from(row.name.trim())[0] ?? '?'}</T>
        </View>
        <View style={{ flex: 1 }}>
          <T size={13} lines={1}>{row.name}</T>
          <T size={10} weight="medium" color={colors.muted} lines={1}>{row.detail}</T>
        </View>
        <T size={12} color={row.pending === '✓' ? colors.settled : colors.danger}>{row.pending}</T>
      </View>)}
    </View>}
    {card.more > 0 && <T size={11} weight="medium" color={colors.muted}>{'+' + card.more}</T>}
    <T size={9} weight="medium" color={colors.muted} align="center">{card.footer}</T>
  </View>;
}
