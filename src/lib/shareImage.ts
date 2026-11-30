// The monthly summary as a picture for WhatsApp: drawn on a canvas from the same text the text share uses.
import { whatsappLink } from '@core/share';

export type SummaryPicture = { brand: string; month: string; headline: string; amount: string; lines: string[]; footer: string };

/** Draws a 1080-wide card: red logo, month, the big amount, one line per employer, and the footer. */
export async function summaryPicture(card: SummaryPicture): Promise<Blob> {
  const width = 1080;
  const lineHeight = 52;
  const height = 520 + card.lines.length * lineHeight + 120;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  await document.fonts?.ready;
  const font = (size: number, weight = 600) => `${weight} ${size}px Hind, "Noto Sans Devanagari", "Noto Sans Kannada", "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans Bengali", sans-serif`;

  ctx.fillStyle = '#F4F6F3';
  ctx.fillRect(0, 0, width, height);
  // Logo: white rupee on red.
  ctx.fillStyle = '#C62828';
  ctx.beginPath();
  ctx.roundRect(64, 56, 96, 96, 22);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = font(64, 700);
  ctx.textAlign = 'center';
  ctx.fillText('₹', 112, 128);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0E5A3A';
  ctx.font = font(44, 700);
  ctx.fillText(card.brand, 188, 104);
  ctx.fillStyle = '#56665D';
  ctx.font = font(34, 500);
  ctx.fillText(card.month, 188, 146);

  // The green panel with the headline amount.
  ctx.fillStyle = '#0E5A3A';
  ctx.beginPath();
  ctx.roundRect(64, 196, width - 128, 236, 36);
  ctx.fill();
  ctx.fillStyle = '#CFE6D9';
  ctx.font = font(36, 600);
  ctx.fillText(card.headline, 112, 262);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = font(104, 700);
  ctx.fillText(card.amount, 112, 386);

  ctx.fillStyle = '#14231B';
  ctx.font = font(34, 500);
  card.lines.forEach((line, index) => ctx.fillText(line, 72, 500 + index * lineHeight, width - 144));
  ctx.fillStyle = '#56665D';
  ctx.font = font(26, 500);
  ctx.fillText(card.footer, 72, height - 56, width - 144);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/png'));
}

/** Shares the picture with the phone's share sheet (WhatsApp is one tap away); otherwise downloads it and opens WhatsApp with the text. */
export async function sharePicture(blob: Blob, text: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], 'mehnatmoney-summary.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], text });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  window.open(whatsappLink(text), '_blank', 'noopener');
  return 'downloaded';
}
