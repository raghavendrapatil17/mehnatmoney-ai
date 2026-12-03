import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { setUsageEnabled, usageEnabled } from '@core/usage';
import { t } from '@/locales/i18n';

/** "Help improve the app": anonymous daily counts, off unless the worker turns it on. */
export function UsageSwitch() {
  const [on, setOn] = useState(usageEnabled());
  return <Card>
    <label className="flex cursor-pointer items-start gap-3">
      <BarChart3 aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-primary" />
      <span className="flex flex-1 flex-col gap-1">
        <span className="text-lg font-bold">{t('usageTitle')}</span>
        <span className="text-sm text-muted-foreground">{t('usageNote')}</span>
      </span>
      <input type="checkbox" role="switch" aria-checked={on} className="mt-1 size-6 accent-[var(--primary)]" checked={on}
        onChange={(event) => { setOn(event.target.checked); void setUsageEnabled(event.target.checked); }} />
    </label>
  </Card>;
}
