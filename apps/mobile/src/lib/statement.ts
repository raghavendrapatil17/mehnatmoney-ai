// The employer statement as a PDF: printed from HTML on the phone, then shared (WhatsApp, Files, print).
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { t } from '@core/i18n.ts';

export async function shareStatement(html: string) {
  if (!html) return false;
  try {
    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: t('statementTitle'), UTI: 'com.adobe.pdf' });
    } else {
      await Print.printAsync({ uri });
    }
    return true;
  } catch {
    return false;
  }
}
