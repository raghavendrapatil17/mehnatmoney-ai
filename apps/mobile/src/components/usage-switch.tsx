// "Help improve the app": anonymous daily counts, off unless the worker turns it on.
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { BarChart3 } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { setUsageEnabled, usageEnabled } from '@core/usage.ts';
import { Card, Txt } from '@/components/ui';
import { colors } from '@/theme';

export function UsageSwitch() {
  const [on, setOn] = useState(usageEnabled());
  return <Card>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <BarChart3 color={colors.primary} size={24} />
      <View style={{ flex: 1 }}>
        <Txt variant="bodyStrong">{t('usageTitle')}</Txt>
        <Txt variant="small">{t('usageNote')}</Txt>
      </View>
      <Switch accessibilityLabel={t('usageTitle')} value={on} trackColor={{ true: colors.primary }}
        onValueChange={(value) => { setOn(value); void setUsageEnabled(value); }} />
    </View>
  </Card>;
}
