// Draws every app icon from one logo: a wage diary page with ₹ and a small marigold microphone badge.
// Run with `node scripts/make-icons.mjs` after changing the logo. Uses Playwright's Chromium to turn SVG into PNG.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const green = '#0E5A3A';

const gradient = '<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#11704A"/><stop offset="1" stop-color="#0B3D29"/></linearGradient></defs>';
const rupee = (width) => `<path d="M200 160h108M200 205h108M200 160c70 0 88 22 88 45s-30 52-88 52l100 86" fill="none" stroke="${green}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const mic = (ring) => `<circle cx="372" cy="392" r="64" fill="${ring}"/><circle cx="372" cy="392" r="54" fill="#F2A516"/>`
  + '<rect x="360" y="360" width="24" height="42" rx="12" fill="#0B3D29"/>'
  + '<path d="M348 392a24 24 0 0 0 48 0M372 416v12" fill="none" stroke="#0B3D29" stroke-width="8" stroke-linecap="round"/>';

/** The full mark (pages, ₹, ruled lines, microphone) drawn on a 512 grid. */
const mark = (ring = green) => '<rect x="140" y="92" width="250" height="318" rx="28" fill="#CFE6D9" transform="rotate(7 265 251)"/>'
  + '<rect x="128" y="104" width="260" height="330" rx="28" fill="#0A3322" opacity=".45"/>'
  + '<rect x="118" y="92" width="260" height="330" rx="28" fill="#fff"/>'
  + '<rect x="118" y="92" width="44" height="330" rx="22" fill="#E3F1E8"/>'
  + [150, 257, 364].map((y) => `<circle cx="140" cy="${y}" r="7" fill="#9CC9B0"/>`).join('')
  + rupee(30)
  + '<path d="M190 378h105M190 404h70" fill="none" stroke="#CFE6D9" stroke-width="10" stroke-linecap="round"/>'
  + mic(ring);

/** For 48 px and below: no fine detail, a thicker ₹. */
const smallMark = '<rect x="140" y="92" width="250" height="318" rx="28" fill="#CFE6D9" transform="rotate(7 265 251)"/>'
  + '<rect x="118" y="92" width="260" height="330" rx="28" fill="#fff"/>'
  + '<rect x="118" y="92" width="44" height="330" rx="22" fill="#E3F1E8"/>'
  + rupee(36) + mic(green);

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${body}</svg>`;
// The mark's centre is about (277, 270); these place it inside each platform's safe area.
const place = (scale, body) => `<g transform="translate(${256 - 277 * scale} ${256 - 270 * scale}) scale(${scale})">${body}</g>`;

export const logos = {
  /** Rounded app icon (web, PWA, Expo legacy icon). */
  icon: svg(gradient + '<rect width="512" height="512" rx="112" fill="url(#bg)"/>' + mark()),
  small: svg('<rect width="512" height="512" rx="112" fill="' + green + '"/>' + smallMark),
  /** Full square, mark inside the 80% circle: PWA maskable and Apple touch icons, which the system rounds itself. */
  square: svg(gradient + '<rect width="512" height="512" fill="url(#bg)"/>' + place(0.8, mark())),
  /** Android adaptive icon foreground: transparent, mark inside the 66 dp safe circle; the background colour is set in app.json. */
  foreground: svg(place(0.62, mark())),
  /** Splash screen image: transparent mark, drawn on the green splash background. */
  splash: svg(place(1, mark())),
};

for (const [name, body] of Object.entries(logos)) writeFileSync(join(root, 'docs/brand', `logo-${name}.svg`), body + '\n');
writeFileSync(join(root, 'public/icon.svg'), logos.icon + '\n');

const outputs = [
  ['public/pwa-64x64.png', 'small', 64], ['public/pwa-192x192.png', 'icon', 192], ['public/pwa-512x512.png', 'icon', 512],
  ['public/maskable-icon-512x512.png', 'square', 512], ['public/apple-touch-icon-180x180.png', 'square', 180],
  ['apps/mobile/assets/icon.png', 'icon', 1024], ['apps/mobile/assets/adaptive-icon.png', 'foreground', 1024],
  ['apps/mobile/assets/splash-icon.png', 'splash', 1024], ['apps/mobile/assets/favicon.png', 'small', 48],
  ['docs/brand/logo-1024.png', 'icon', 1024],
];

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(name, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${logos[name].replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
for (const [file, name, size] of outputs) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), await render(name, size));
}

// The picture Android shows in its widget list (sample amounts, like apps' own previews).
await page.setViewportSize({ width: 500, height: 220 });
await page.setContent(`<html><body style="margin:0;background:transparent;font-family:sans-serif">
<div style="width:500px;height:220px;box-sizing:border-box;border-radius:48px;padding:32px;display:flex;align-items:center;
background:linear-gradient(#11704A,#0B3D29)"><div style="flex:1;color:#CFE6D9;font-size:26px">
<div style="display:flex;align-items:center;gap:12px">${logos.small.replace('<svg ', '<svg width="36" height="36" ')}Total pending</div>
<div style="color:#fff;font-size:60px;font-weight:700;margin:6px 0">₹4,000</div><div>Money in hand: ₹1,300</div></div>
<div style="width:120px;height:120px;border-radius:60px;background:#F2A516;display:grid;place-items:center">
<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#0B3D29" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="#0B3D29"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>
</div></div></body></html>`);
writeFileSync(join(root, 'apps/mobile/assets/widget-preview.png'), await page.screenshot({ omitBackground: true }));

// favicon.ico holding 16, 32 and 48 px PNGs (the ICO format allows PNG entries).
const images = [];
for (const size of [16, 32, 48]) images.push({ size, data: await render('small', size) });
await browser.close();
const header = Buffer.alloc(6 + 16 * images.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
let offset = header.length;
images.forEach(({ size, data }, index) => {
  const at = 6 + 16 * index;
  header.writeUInt8(size, at); header.writeUInt8(size, at + 1); header.writeUInt16LE(1, at + 4); header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(data.length, at + 8); header.writeUInt32LE(offset, at + 12);
  offset += data.length;
});
writeFileSync(join(root, 'public/favicon.ico'), Buffer.concat([header, ...images.map((image) => image.data)]));
console.log('icons written:', outputs.length + 2);
