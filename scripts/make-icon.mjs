// Draws Claudia's icon and writes assets/brand/claudia.{svg,png,ico}.
//   node scripts/make-icon.mjs [preview.png]
// Needs Playwright's Chromium (not a dependency: only run this when changing the icon).
// The .ico gets a hand-tuned drawing per size (small sizes drop the sparkle and thicken
// the ring, so they stay crisp in the tray) as 32-bit bitmaps, plus a 256px PNG.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'assets', 'brand');
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];
const PNG_SIZE = 512;

/** The icon at `size` pixels. Drawn on a 256 grid. */
export function iconSvg(size) {
  const small = size <= 24;
  const pad = small ? 4 : 14;
  const box = 256 - pad * 2;
  const radius = small ? 60 : 58;
  const ring = small ? 44 : 34;
  // The C: a ring open towards the right, round ends.
  const r = small ? 70 : 64;
  const gap = small ? 46 : 50; // degrees either side of 3 o'clock
  const rad = (d) => (d * Math.PI) / 180;
  const cx = 128;
  const cy = 128;
  const x1 = cx + r * Math.cos(rad(gap));
  const y1 = cy - r * Math.sin(rad(gap));
  const x2 = cx + r * Math.cos(rad(gap));
  const y2 = cy + r * Math.sin(rad(gap));
  const arc = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 1 0 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  // A four-pointed sparkle sitting in the C's opening.
  const sx = 194;
  const sy = 128;
  const arm = 36;
  const waist = 9;
  const sparkle =
    `M ${sx} ${sy - arm} Q ${sx + waist} ${sy - waist} ${sx + arm} ${sy} ` +
    `Q ${sx + waist} ${sy + waist} ${sx} ${sy + arm} Q ${sx - waist} ${sy + waist} ${sx - arm} ${sy} ` +
    `Q ${sx - waist} ${sy - waist} ${sx} ${sy - arm} Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff8a5c"/>
      <stop offset="0.55" stop-color="#e2507a"/>
      <stop offset="1" stop-color="#7c4dff"/>
    </linearGradient>
    <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="0.5" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="${pad}" y="${pad}" width="${box}" height="${box}" rx="${radius}" fill="url(#bg)"/>
  ${small ? '' : `<rect x="${pad}" y="${pad}" width="${box}" height="${box}" rx="${radius}" fill="url(#shine)"/>`}
  <path d="${arc}" fill="none" stroke="#fff" stroke-width="${ring}" stroke-linecap="round"/>
  ${small ? '' : `<path d="${sparkle}" fill="#fff"/>`}
</svg>`;
}

/** RGBA pixels (and a PNG) for each size, drawn by Chromium. */
async function render(sizes) {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const out = new Map();
    for (const size of sizes) {
      const result = await page.evaluate(
        async ({ svg, size }) => {
          const img = new Image();
          img.src = 'data:image/svg+xml;base64,' + btoa(svg);
          await img.decode();
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, size, size);
          return { rgba: Array.from(ctx.getImageData(0, 0, size, size).data), png: canvas.toDataURL('image/png') };
        },
        { svg: iconSvg(size), size },
      );
      out.set(size, { rgba: Uint8Array.from(result.rgba), png: Buffer.from(result.png.split(',')[1], 'base64') });
    }
    return out;
  } finally {
    await browser.close();
  }
}

/** A 32-bit icon bitmap: BITMAPINFOHEADER, bottom-up BGRA rows, then the AND mask. */
function bmpEntry(size, rgba) {
  const maskRow = Math.ceil(size / 32) * 4;
  const buf = Buffer.alloc(40 + size * size * 4 + maskRow * size);
  buf.writeUInt32LE(40, 0);
  buf.writeInt32LE(size, 4);
  buf.writeInt32LE(size * 2, 8);
  buf.writeUInt16LE(1, 12);
  buf.writeUInt16LE(32, 14);
  buf.writeUInt32LE(size * size * 4 + maskRow * size, 20);
  let o = 40;
  for (let y = size - 1; y >= 0; y--) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      buf[o++] = rgba[i + 2];
      buf[o++] = rgba[i + 1];
      buf[o++] = rgba[i];
      buf[o++] = rgba[i + 3];
    }
  }
  for (let y = size - 1; y >= 0; y--) {
    for (let x = 0; x < size; x++) {
      if (rgba[(y * size + x) * 4 + 3] === 0) buf[o + (x >> 3)] |= 0x80 >> (x & 7);
    }
    o += maskRow;
  }
  return buf;
}

export function packIco(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, n) => {
    const e = 6 + n * 16;
    header[e] = size >= 256 ? 0 : size;
    header[e + 1] = size >= 256 ? 0 : size;
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.data)]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const preview = process.argv[2];
  const drawn = await render([...ICO_SIZES, PNG_SIZE]);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'claudia.svg'), iconSvg(256) + '\n');
  fs.writeFileSync(path.join(outDir, 'claudia.png'), drawn.get(PNG_SIZE).png);
  const ico = packIco(
    ICO_SIZES.map((size) => ({ size, data: size >= 256 ? drawn.get(size).png : bmpEntry(size, drawn.get(size).rgba) })),
  );
  fs.writeFileSync(path.join(outDir, 'claudia.ico'), ico);
  console.log(`wrote ${path.relative(root, outDir)}/claudia.{svg,png,ico} (${ico.length} bytes, sizes ${ICO_SIZES.join(', ')})`);
  if (preview) {
    // Every size at 1:1 and the small ones blown up, on light and dark, to check by eye.
    const require = createRequire(import.meta.url);
    const { chromium } = require('playwright');
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 900, height: 420 } });
    const cells = (bg) =>
      `<div style="background:${bg};padding:16px;display:flex;gap:18px;align-items:end">` +
      ICO_SIZES.map((s) => `<img src="data:image/png;base64,${drawn.get(s).png.toString('base64')}" width="${s}" height="${s}">`).join('') +
      [16, 24, 32].map((s) => `<img src="data:image/png;base64,${drawn.get(s).png.toString('base64')}" width="${s * 4}" height="${s * 4}" style="image-rendering:pixelated">`).join('') +
      '</div>';
    await page.setContent(`<body style="margin:0">${cells('#f3f3f3')}${cells('#1f1f1f')}</body>`);
    await page.screenshot({ path: preview, fullPage: true });
    await browser.close();
    console.log('preview:', preview);
  }
}
