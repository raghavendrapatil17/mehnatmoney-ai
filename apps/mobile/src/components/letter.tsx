// Item 12: a polite letter about unpaid wages, from fixed templates and the worker's own records.
import { useState } from 'react';
import { Share, View } from 'react-native';
import { FileText, Mail, Share2 } from 'lucide-react-native';
import { employerLetter } from '@core/advice.ts';
import type { DiaryData, Employer } from '@core/demoLedger.ts';
import type { Language } from '@core/format.ts';
import { t } from '@core/i18n.ts';
import { Button, Card, Notice, Txt } from '@/components/ui';
import { shareStatement } from '@/lib/statement';
import { colors } from '@/theme';

const escapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text: string) => text.replace(/[&<>"]/g, (char) => escapes[char]);

export function LetterCard({ data, employer, language, today }: { data: DiaryData; employer: Employer; language: Language; today: string }) {
  const [open, setOpen] = useState(false);
  const letter = employerLetter(data, employer, data.profile, language, today);
  if (!open) return <Button variant="secondary" icon={Mail} label={t('writeLetter')} onPress={() => setOpen(true)} />;
  if (!letter) return <Notice tone="grey"><Txt>{t('letterNothing')}</Txt></Notice>;
  const html = '<!doctype html><meta charset="utf-8"><body style="font:16px/1.6 sans-serif;margin:40px;white-space:pre-line">'
    + escape(letter) + '</body>';
  return <Card>
    <Txt variant="heading" accessibilityRole="header">{t('letterTitle')}</Txt>
    <View style={{ backgroundColor: colors.ground, borderRadius: 12, padding: 12 }}><Txt>{letter}</Txt></View>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button stacked variant="whatsapp" icon={Share2} label={t('share')} style={{ flex: 1 }}
        onPress={() => void Share.share({ message: employerLetter(data, employer, data.profile, language, today, true) ?? letter })
          .catch(() => undefined)} />
      <Button stacked variant="quick" icon={FileText} label={t('printLetter')} style={{ flex: 1 }}
        onPress={() => void shareStatement(html)} />
    </View>
  </Card>;
}
