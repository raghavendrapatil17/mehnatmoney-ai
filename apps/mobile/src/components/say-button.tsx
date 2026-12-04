import { View } from 'react-native';
import { Mic, Square } from 'lucide-react-native';
import type { Language } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { Button, Txt } from '@/components/ui';
import { useListen } from '@/lib/useListen';
import { colors } from '@/theme';

/**
 * A mic under a text box, for people who find typing hard: tap, say the name, and it is written in the box.
 * The phone's own recogniser turns speech into text; nothing is stored (rule 8).
 */
export function SayButton({ language, onText }: { language: Language; onText: (text: string) => void }) {
  const listen = useListen(language, (text) => {
    const clean = text.replace(/[।॥.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
    if (clean) onText(clean.slice(0, 80));
  });
  return <View style={{ gap: 4 }}>
    <Button variant={listen.listening ? 'secondary' : 'mic'} icon={listen.listening ? Square : Mic}
      label={t(listen.listening ? 'listeningTitle' : 'sayIt')}
      onPress={() => (listen.listening ? listen.stop() : void listen.start())} />
    {listen.error && <Txt variant="small" style={{ color: colors.dangerInk }}>{t(listen.error)}</Txt>}
  </View>;
}
