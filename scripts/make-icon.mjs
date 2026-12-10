// Draws Claudia's built-in icons into assets/brand/icons: <file>.ico (every size Windows
// asks for) and <file>.png (256 px), icons.json (the designs Claudia Settings offers), and
// assets/brand/claudia.svg.
//   node scripts/make-icon.mjs [preview.png]
// Needs Playwright's Chromium (not a dependency: only run this when changing the icons).
//
// The glyph is Claudia's own: a round C with a four-point sparkle in its opening (the icon
// from Claudia's first version). Never Claude's spark or anything shaped like it: Claude's
// own icon is never shipped, and Claudia reads it from the installed Claude when needed.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'assets', 'brand', 'icons');
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];
const PNG_SIZE = 256;
/** Drawn this many times bigger, then scaled down, so the edges come out smooth. */
const SUPERSAMPLE = 4;

const PRIDE = ['#e40303', '#ff8c00', '#ffed00', '#008026', '#004dff', '#750787'];
const TILES = {
  light: { from: '#ffffff', to: '#f0f0f0', edge: 'rgba(0,0,0,0.13)' },
  dark: { from: '#2b2b2b', to: '#151515', edge: 'rgba(255,255,255,0.16)' },
};
const INK = { light: '#111111', dark: '#ffffff' };

/**
 * Every file drawn: app icons (a tile with the glyph on it) and tray icons (the glyph
 * alone, in place of Claude's tray icon).
 */
export const FILES = [
  { file: 'claudia-light', tile: 'light', glyph: INK.light },
  { file: 'claudia-dark', tile: 'dark', glyph: INK.dark },
  { file: 'pride-light', tile: 'light', glyph: 'pride' },
  { file: 'pride-dark', tile: 'dark', glyph: 'pride' },
  { file: 'tray-black', glyph: INK.light },
  { file: 'tray-white', glyph: INK.dark },
  { file: 'tray-pride', glyph: 'pride' },
];

/**
 * The designs Claudia Settings offers, in order (the first is the default). Each names its
 * file for a light and a dark taskbar, and what Claude's tray icon becomes: "mono" is the
 * black or white glyph, whichever color Claude itself would show.
 */
export const DESIGNS = [
  { id: 'claudia', label: 'Claudia', light: 'claudia-light', dark: 'claudia-dark', tray: 'mono' },
  { id: 'inverted', label: 'Claudia Inverted', light: 'claudia-dark', dark: 'claudia-light', tray: 'mono' },
  { id: 'pride', label: 'Pride', light: 'pride-light', dark: 'pride-dark', tray: 'tray-pride' },
  { id: 'pride-inverted', label: 'Pride Inverted', light: 'pride-dark', dark: 'pride-light', tray: 'tray-pride' },
];

/** The C and the sparkle, white, in a 256 grid; `scale` 1 spans x 47..230, y 47..209. */
function glyph({ scale, stroke }) {
  const c = `<path d="M 169.14 78.97 A 64 64 0 1 0 169.14 177.03" fill="none" stroke="#fff" stroke-width="${stroke}" stroke-linecap="round"/>`;
  const sparkle = '<path d="M 194 92 Q 203 119 230 128 Q 203 137 194 164 Q 185 137 158 128 Q 185 119 194 92 Z" fill="#fff"/>';
  // Centered: the glyph's middle is at x 138.5.
  return `<g transform="translate(128 128) scale(${scale}) translate(-138.5 -128)">${c}${sparkle}</g>`;
}

/** One file at `size` pixels. */
export function iconSvg(size, spec = FILES[1]) {
  const small = size <= 24;
  const tray = !spec.tile;
  // Small and tray icons get a bigger, bolder glyph so it still reads at 16 px.
  const scale = tray ? (small ? 1.36 : 1.3) : small ? 0.96 : 0.82;
  const stroke = small ? 42 : 34;
  const defs = [`<mask id="glyph" maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">${glyph({ scale, stroke })}</mask>`];
  let ink = spec.glyph;
  if (spec.glyph === 'pride') {
    const n = PRIDE.length;
    const stops = PRIDE.flatMap((c, i) => [`<stop offset="${i / n}" stop-color="${c}"/>`, `<stop offset="${(i + 1) / n}" stop-color="${c}"/>`]);
    const half = 98 * scale;
    defs.push(`<linearGradient id="pride" gradientUnits="userSpaceOnUse" x1="0" y1="${128 - half}" x2="0" y2="${128 + half}">${stops.join('')}</linearGradient>`);
    ink = 'url(#pride)';
  }
  let tile = '';
  if (spec.tile) {
    const t = TILES[spec.tile];
    const pad = small ? 1 : 16;
    const edge = small ? 10 : 2.5;
    defs.push(`<linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.from}"/><stop offset="1" stop-color="${t.to}"/></linearGradient>`);
    const box = 256 - pad * 2;
    const r = small ? 64 : 58;
    tile = `<rect x="${pad + edge / 2}" y="${pad + edge / 2}" width="${box - edge}" height="${box - edge}" rx="${r - edge / 2}" fill="url(#tile)" stroke="${t.edge}" stroke-width="${edge}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256">
  <defs>${defs.join('')}</defs>
  ${tile}
  <rect width="256" height="256" fill="${ink}" mask="url(#glyph)"/>
</svg>`;
}

/** RGBA pixels and a PNG for each [file spec, size], drawn by Chromium. */
async function render(jobs) {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const out = new Map();
    for (const [spec, size] of jobs) {
      const result = await page.evaluate(
        async ({ svg, size, scale }) => {
          const img = new Image();
          img.src = 'data:image/svg+xml;base64,' + btoa(svg);
          await img.decode();
          // Draw big, then halve until it's the right size: smooth edges at every size.
          let canvas = document.createElement('canvas');
          canvas.width = canvas.height = size * scale;
          canvas.getContext('2d').drawImage(img, 0, 0, size * scale, size * scale);
          while (canvas.width > size) {
            const next = document.createElement('canvas');
            next.width = next.height = Math.max(size, canvas.width / 2);
            const ctx = next.getContext('2d');
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(canvas, 0, 0, next.width, next.height);
            canvas = next;
          }
          const ctx = canvas.getContext('2d');
          return { rgba: Array.from(ctx.getImageData(0, 0, size, size).data), png: canvas.toDataURL('image/png') };
        },
        { svg: iconSvg(size * SUPERSAMPLE, spec), size, scale: SUPERSAMPLE },
      );
      out.set(`${spec.file}@${size}`, { rgba: Uint8Array.from(result.rgba), png: Buffer.from(result.png.split(',')[1], 'base64') });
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
  const drawn = await render(FILES.flatMap((f) => sizes.map((size) => [f, size])));
  const get = (f, size) => drawn.get(`${f.file}@${size}`);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(root, 'assets', 'brand', 'claudia.svg'), iconSvg(256, FILES[1]) + '\n');
  for (const f of FILES) {
    fs.writeFileSync(path.join(outDir, `${f.file}.png`), get(f, PNG_SIZE).png);
    const ico = packIco(ICO_SIZES.map((size) => ({ size, data: size >= 256 ? get(f, size).png : bmpEntry(size, get(f, size).rgba) })));
    fs.writeFileSync(path.join(outDir, `${f.file}.ico`), ico);
  }
  fs.writeFileSync(path.join(outDir, 'icons.json'), JSON.stringify(DESIGNS, null, 2) + '\n');
  console.log(`wrote ${FILES.length} icons for ${DESIGNS.length} designs to ${path.relative(root, outDir)} (sizes ${ICO_SIZES.join(', ')})`);
  if (preview) {
    // Every file at its real sizes and blown up, on light and dark, to check by eye.
    const require = createRequire(import.meta.url);
    const { chromium } = require('playwright');
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 200 } });
    const img = (f, s, scale = 1) =>
      `<img src="data:image/png;base64,${get(f, s).png.toString('base64')}" width="${s * scale}" height="${s * scale}"${scale > 1 ? ' style="image-rendering:pixelated"' : ''}>`;
    const row = (f, bg) =>
      `<div style="background:${bg};padding:10px 16px;display:flex;gap:16px;align-items:end;font:12px sans-serif;color:${bg === '#f3f3f3' ? '#333' : '#ddd'}">` +
      `<span style="width:90px">${f.file}</span>` + ICO_SIZES.map((s) => img(f, s)).join('') + img(f, 16, 4) + img(f, 32, 2) + '</div>';
    await page.setContent(`<body style="margin:0">${FILES.map((f) => row(f, '#f3f3f3') + row(f, '#1f1f1f')).join('')}</body>`);
    await page.screenshot({ path: preview, fullPage: true });
    await browser.close();
    console.log('preview:', preview);
  }
}
