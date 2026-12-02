// The monthly summary as a picture for WhatsApp: drawn on a canvas from the same text the text share uses.
import { whatsappLink } from '@core/share';
import type { ShareCard } from '@core/insights';

/**
 * Draws the monthly card (1080 wide): logo, name and month; the green panel with the total, days, a received bar,
 * received and pending; three tiles; one row per employer; and the footer with the date.
 */
export async function summaryPicture(card: ShareCard): Promise<Blob> {
  const width = 1080;
  const pad = 64;
  const rowHeight = 112;
  const height = 806 + (card.rows.length ? card.rows.length * rowHeight + 24 : 0) + (card.more ? 56 : 0) + 130;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  await document.fonts?.ready;
  const font = (size: number, weight = 600) => `${weight} ${size}px Hind, "Noto Sans Devanagari", "Noto Sans Kannada", "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans Bengali", sans-serif`;
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };
  const text = (value: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left', max?: number) => {
    ctx.fillStyle = color;
    ctx.font = font(size, weight);
    ctx.textAlign = align;
    ctx.fillText(value, x, y, max);
  };

  ctx.fillStyle = '#F4F6F3';
  ctx.fillRect(0, 0, width, height);

  // Header: logo, brand and name, month on the right.
  box(pad, 56, 104, 104, 26, '#C62828');
  text('₹', pad + 52, 136, 70, 700, '#FFFFFF', 'center');
  text(card.brand, pad + 132, 100, 44, 700, '#0E5A3A', 'left', 520);
  if (card.worker) text(card.worker, pad + 132, 148, 32, 500, '#3D4A43', 'left', 520);
  text(card.month, width - pad, 112, 40, 700, '#14231B', 'right');

  // Green panel.
  box(pad, 200, width - pad * 2, 380, 44, '#0E5A3A');
  text(card.headline, pad + 48, 276, 36, 600, '#CFE6D9');
  text(card.amount, pad + 48, 400, 120, 700, '#FFFFFF', 'left', 640);
  text(card.days, width - pad - 48, 400, 34, 500, '#CFE6D9', 'right');
  box(pad + 48, 446, width - pad * 2 - 96, 22, 11, 'rgba(255,255,255,0.18)');
  if (card.progress) box(pad + 48, 446, Math.max(22, (width - pad * 2 - 96) * card.progress / 100), 22, 11, '#F2A516');
  text(card.received, pad + 48, 530, 36, 600, '#FFFFFF', 'left', 440);
  text(card.pending, width - pad - 48, 530, 36, 600, '#FFFFFF', 'right', 440);

  // Three tiles.
  const tileWidth = (width - pad * 2 - 48) / 3;
  card.tiles.forEach((tile, index) => {
    const x = pad + index * (tileWidth + 24);
    box(x, 616, tileWidth, 150, 28, '#FFFFFF');
    text(tile.label, x + 28, 672, 28, 600, '#56665D', 'left', tileWidth - 56);
    text(tile.value, x + 28, 732, 40, 700, '#14231B', 'left', tileWidth - 56);
  });

  // One row per employer.
  let y = 806;
  if (card.rows.length) {
    box(pad, y, width - pad * 2, card.rows.length * rowHeight + 24, 32, '#FFFFFF');
    card.rows.forEach((row, index) => {
      const top = y + 12 + index * rowHeight;
      if (index) {
        ctx.fillStyle = '#E1E8E3';
        ctx.fillRect(pad + 32, top, width - pad * 2 - 64, 2);
      }
      box(pad + 32, top + 22, 68, 68, 34, '#E3F1E8');
      text(Array.from(row.name.trim())[0] ?? '?', pad + 66, top + 70, 34, 700, '#0E5A3A', 'center');
      text(row.name, pad + 124, top + 54, 36, 700, '#14231B', 'left', 480);
      text(row.detail, pad + 124, top + 94, 28, 500, '#56665D', 'left', 480);
      text(row.pending, width - pad - 32, top + 70, 32, 700, row.pending === '✓' ? '#067647' : '#B42318', 'right', 340);
    });
    y += card.rows.length * rowHeight + 24;
  }
  if (card.more) text('+' + card.more, pad + 32, y + 44, 30, 600, '#56665D');

  text(card.footer, width / 2, height - 56, 26, 500, '#56665D', 'center', width - pad * 2);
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
