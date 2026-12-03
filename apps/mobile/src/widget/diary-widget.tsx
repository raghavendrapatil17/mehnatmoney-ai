'use no memo';
// Home-screen widget (Android): total pending, money in hand, and a microphone that opens voice entry.
// Widgets are drawn from plain data, so the app saves a small snapshot (see snapshot.ts) whenever the diary changes.
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { t } from '@core/i18n.ts';
import type { WidgetSnapshot } from '@core/widget.ts';

const MIC = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#0B3D29" stroke-width="2.2" stroke-linecap="round">'
  + '<rect x="9" y="3" width="6" height="11" rx="3" fill="#0B3D29"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect x="118" y="92" width="260" height="330" rx="28" fill="#fff"/>'
  + '<path d="M200 160h108M200 205h108M200 160c70 0 88 22 88 45s-30 52-88 52l100 86" fill="none" stroke="#0E5A3A" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function DiaryWidget({ snapshot }: { snapshot: WidgetSnapshot | null }) {
  const lng = snapshot?.language ?? 'hi';
  const say = (key: string) => t(key, { lng });
  const locked = snapshot && snapshot.pending === null;
  return <FlexWidget clickAction="OPEN_APP" accessibilityLabel="MehnatMoney" style={{
    height: 'match_parent', width: 'match_parent', flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 24,
    backgroundGradient: { from: '#11704A', to: '#0B3D29', orientation: 'TOP_BOTTOM' },
  }}>
    <FlexWidget style={{ flex: 1, flexDirection: 'column', justifyContent: 'center' }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
        <SvgWidget svg={LOGO} style={{ width: 18, height: 18, marginRight: 6 }} />
        <TextWidget text={say('totalPending')} maxLines={1} truncate="END" style={{ fontSize: 13, color: '#CFE6D9' }} />
      </FlexWidget>
      {!snapshot || locked
        ? <TextWidget text={say(locked ? 'widgetLocked' : 'widgetEmpty')} maxLines={3} style={{ fontSize: 14, color: '#FFFFFF' }} />
        : <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={snapshot.pending ?? ''} maxLines={1} truncate="END" style={{ fontSize: 30, fontWeight: '700', color: '#FFFFFF' }} />
          <TextWidget text={`${say('moneyInHand')}: ${snapshot.inHand ?? ''}`} maxLines={1} truncate="END"
            style={{ fontSize: 13, color: '#CFE6D9', marginTop: 2 }} />
        </FlexWidget>}
    </FlexWidget>
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: 'mehnatmoney://voice' }} accessibilityLabel={say('speakEntry')}
      style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: '#F2A516', alignItems: 'center', justifyContent: 'center', marginLeft: 12 }}>
      <SvgWidget svg={MIC} style={{ width: 28, height: 28 }} />
    </FlexWidget>
  </FlexWidget>;
}
