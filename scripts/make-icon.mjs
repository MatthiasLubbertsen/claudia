// Draws Claudia's built-in app icons and writes assets/brand/icons/<id>.{ico,png} plus
// icons.json (the list Claudia Settings shows), and assets/brand/claudia.svg.
//   node scripts/make-icon.mjs [preview.png]
// Needs Playwright's Chromium (not a dependency: only run this when changing the icons).
// Each .ico gets a drawing per size (small sizes drop the sparkle and thicken the ring,
// so they stay crisp in the tray) as 32-bit bitmaps, plus a 256 px PNG.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'assets', 'brand', 'icons');
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];
const PNG_SIZE = 256;

const CORAL_VIOLET = [['#ff8a5c', 0], ['#e2507a', 0.55], ['#7c4dff', 1]];

/** The built-in designs, in the order Claudia Settings shows them. The first is the default. */
export const DESIGNS = [
  { id: 'claudia', label: 'Claudia', tile: CORAL_VIOLET, glyph: '#ffffff', shine: true },
  { id: 'midnight', label: 'Midnight', tile: [['#2a2740', 0], ['#14131d', 1]], glyph: CORAL_VIOLET, sparkle: '#ffd27a', border: 'rgba(255,255,255,0.14)' },
  { id: 'daylight', label: 'Daylight', tile: [['#ffffff', 0], ['#efe9f8', 1]], glyph: CORAL_VIOLET, sparkle: '#ff8a5c', border: '#d8d0e6' },
  {
    id: 'pride', label: 'Pride', glyph: '#ffffff', outline: 'rgba(40,20,60,0.35)',
    stripes: ['#e40303', '#ff8c00', '#ffed00', '#008026', '#004dff', '#750787'],
  },
  { id: 'mocha', label: 'Mocha', tile: [['#1e1e2e', 0], ['#181825', 1]], glyph: '#cba6f7', sparkle: '#f5c2e7', border: 'rgba(255,255,255,0.14)' },
  { id: 'nord', label: 'Nord', tile: [['#3b4252', 0], ['#2e3440', 1]], glyph: '#88c0d0', sparkle: '#ebcb8b', border: 'rgba(255,255,255,0.14)' },
  { id: 'mono', label: 'Mono', tile: [['#1c1c1c', 0], ['#0a0a0a', 1]], glyph: '#ffffff', border: 'rgba(255,255,255,0.14)' },
];

const stops = (list) => list.map(([c, o]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
const paint = (value, id) => (Array.isArray(value) ? `url(#${id})` : value);

/** One design at `size` pixels, drawn on a 256 grid. */
export function iconSvg(size, design = DESIGNS[0]) {
  const small = size <= 24;
  const pad = small ? 4 : 14;
  const box = 256 - pad * 2;
  const radius = small ? 60 : 58;
  const ring = small ? 44 : 34;
  // The C: a ring open towards the right, round ends.
  const r = small ? 70 : 64;
  const gap = small ? 46 : 50; // degrees either side of 3 o'clock
  const rad = (d) => (d * Math.PI) / 180;
  const x = (128 + r * Math.cos(rad(gap))).toFixed(2);
  const y1 = (128 - r * Math.sin(rad(gap))).toFixed(2);
  const y2 = (128 + r * Math.sin(rad(gap))).toFixed(2);
  const arc = `M ${x} ${y1} A ${r} ${r} 0 1 0 ${x} ${y2}`;
  // A four-pointed sparkle sitting in the C's opening.
  const [sx, sy, arm, waist] = [194, 128, 36, 9];
  const sparkle =
    `M ${sx} ${sy - arm} Q ${sx + waist} ${sy - waist} ${sx + arm} ${sy} ` +
    `Q ${sx + waist} ${sy + waist} ${sx} ${sy + arm} Q ${sx - waist} ${sy + waist} ${sx - arm} ${sy} ` +
    `Q ${sx - waist} ${sy - waist} ${sx} ${sy - arm} Z`;
  const defs = [];
  let tileFill;
  if (design.stripes) {
    const n = design.stripes.length;
    const list = design.stripes.flatMap((c, i) => [[c, i / n], [c, (i + 1) / n]]);
    defs.push(`<linearGradient id="tile" x1="0" y1="0" x2="0.35" y2="1">${stops(list)}</linearGradient>`);
    tileFill = 'url(#tile)';
  } else {
    defs.push(`<linearGradient id="tile" x1="0" y1="0" x2="1" y2="1">${stops(design.tile)}</linearGradient>`);
    tileFill = 'url(#tile)';
  }
  if (Array.isArray(design.glyph)) {
    defs.push(`<linearGradient id="glyph" gradientUnits="userSpaceOnUse" x1="40" y1="40" x2="216" y2="216">${stops(design.glyph)}</linearGradient>`);
  }
  defs.push('<linearGradient id="shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.22"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/></linearGradient>');
  const glyph = paint(design.glyph, 'glyph');
  const sparkleFill = design.sparkle ?? glyph;
  const tileRect = (fill, extra = '') => `<rect x="${pad}" y="${pad}" width="${box}" height="${box}" rx="${radius}" fill="${fill}"${extra}/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256">
  <defs>${defs.join('')}</defs>
  ${tileRect(tileFill, design.border ? ` stroke="${design.border}" stroke-width="${small ? 8 : 4}"` : '')}
  ${design.shine && !small ? tileRect('url(#shine)') : ''}
  ${design.outline ? `<path d="${arc}" fill="none" stroke="${design.outline}" stroke-width="${ring + (small ? 12 : 10)}" stroke-linecap="round"/>` : ''}
  <path d="${arc}" fill="none" stroke="${glyph}" stroke-width="${ring}" stroke-linecap="round"/>
  ${small ? '' : `${design.outline ? `<path d="${sparkle}" fill="none" stroke="${design.outline}" stroke-width="10" stroke-linejoin="round"/>` : ''}<path d="${sparkle}" fill="${sparkleFill}"/>`}
</svg>`;
}

/** RGBA pixels and a PNG for each [design, size], drawn by Chromium. */
async function render(jobs) {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const out = new Map();
    for (const [design, size] of jobs) {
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
        { svg: iconSvg(size, design), size },
      );
      out.set(`${design.id}@${size}`, { rgba: Uint8Array.from(result.rgba), png: Buffer.from(result.png.split(',')[1], 'base64') });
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
  const sizes = [...new Set([...ICO_SIZES, PNG_SIZE])];
  const drawn = await render(DESIGNS.flatMap((d) => sizes.map((size) => [d, size])));
  const get = (d, size) => drawn.get(`${d.id}@${size}`);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(root, 'assets', 'brand', 'claudia.svg'), iconSvg(256) + '\n');
  for (const d of DESIGNS) {
    fs.writeFileSync(path.join(outDir, `${d.id}.png`), get(d, PNG_SIZE).png);
    const ico = packIco(ICO_SIZES.map((size) => ({ size, data: size >= 256 ? get(d, size).png : bmpEntry(size, get(d, size).rgba) })));
    fs.writeFileSync(path.join(outDir, `${d.id}.ico`), ico);
  }
  fs.writeFileSync(path.join(outDir, 'icons.json'), JSON.stringify(DESIGNS.map(({ id, label }) => ({ id, label })), null, 2) + '\n');
  console.log(`wrote ${DESIGNS.length} icons to ${path.relative(root, outDir)} (sizes ${ICO_SIZES.join(', ')})`);
  if (preview) {
    // Every design at its real sizes and blown up, on light and dark, to check by eye.
    const require = createRequire(import.meta.url);
    const { chromium } = require('playwright');
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 980, height: 200 } });
    const img = (d, s, scale = 1) =>
      `<img src="data:image/png;base64,${get(d, s).png.toString('base64')}" width="${s * scale}" height="${s * scale}"${scale > 1 ? ' style="image-rendering:pixelated"' : ''}>`;
    const row = (d, bg) =>
      `<div style="background:${bg};padding:10px 16px;display:flex;gap:16px;align-items:end;font:12px sans-serif;color:${bg === '#f3f3f3' ? '#333' : '#ddd'}">` +
      `<span style="width:70px">${d.label}</span>` + ICO_SIZES.map((s) => img(d, s)).join('') + img(d, 16, 3) + img(d, 32, 2) + '</div>';
    await page.setContent(`<body style="margin:0">${DESIGNS.map((d) => row(d, '#f3f3f3') + row(d, '#1f1f1f')).join('')}</body>`);
    await page.screenshot({ path: preview, fullPage: true });
    await browser.close();
    console.log('preview:', preview);
  }
}
