// The browser share sheet; the summary text itself comes from the shared core.
export { summaryText, whatsappLink } from '@core/share';

/** Uses the phone's share sheet (WhatsApp is one tap away); otherwise copies the text. */
export async function shareSummary(text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ text });
      return 'shared';
    }
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') return 'failed';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
