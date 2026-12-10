// Draws Claudia's built-in icons into assets/brand/icons: <file>.ico (every size Windows
// asks for) and <file>.png (256 px), icons.json (the designs Claudia Settings offers), and
// assets/brand/claudia.svg.
//   node scripts/make-icon.mjs [preview.png]
// Needs Playwright's Chromium (not a dependency: only run this when changing the icons).
//
// The glyph is Claude's spark made soft and bubbly, the way Slick turned Slack's logo into
// a round #: the same twelve uneven rays, as round-ended bars with smooth corners where they
// meet. Claude's own icon is never shipped; Claudia reads it from the installed Claude.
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

/** Claude's spark: each ray's direction (degrees, clockwise from 3 o'clock) and length. */
const RAYS = [
  [20.5, 174.5], [43.5, 194], [60, 189], [94.5, 195.5], [121, 195.5], [145.5, 188],
  [175.5, 184], [211, 194.5], [242, 205], [278.5, 179], [311, 185], [352, 182.5],
];
const LONGEST = Math.max(...RAYS.map(([, l]) => l));

const PRIDE = ['#e40303', '#ff8c00', '#ffed00', '#008026', '#004dff', '#750787'];
const TILES = {
  light: { from: '#ffffff', to: '#f0f0f0', edge: 'rgba(0,0,0,0.13)' },
  dark: { from: '#2b2b2b', to: '#151515', edge: 'rgba(255,255,255,0.16)' },
};
const INK = { light: '#111111', dark: '#ffffff' };

/**
 * Every file drawn: app icons (a tile with the spark on it) and tray icons (the spark
 * alone, like Claude's own tray icon).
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
 * black or white spark, whichever Claude itself would show.
 */
export const DESIGNS = [
  { id: 'claudia', label: 'Claudia', light: 'claudia-light', dark: 'claudia-dark', tray: 'mono' },
  { id: 'inverted', label: 'Claudia Inverted', light: 'claudia-dark', dark: 'claudia-light', tray: 'mono' },
  { id: 'pride', label: 'Pride', light: 'pride-light', dark: 'pride-dark', tray: 'tray-pride' },
  { id: 'pride-inverted', label: 'Pride Inverted', light: 'pride-dark', dark: 'pride-light', tray: 'tray-pride' },
];

/** The spark's bars in a 256 grid, nudged up a little so it sits in the middle. */
function rays({ radius, width, hub }) {
  const [cx, cy] = [128, 128 - radius * 0.035];
  const bars = RAYS.map(([deg, length]) => {
    const t = (deg * Math.PI) / 180;
    const reach = (length / LONGEST) * radius - width / 2; // the round end adds width/2
    return `<line x1="${cx}" y1="${cy.toFixed(2)}" x2="${(cx + reach * Math.cos(t)).toFixed(2)}" y2="${(cy + reach * Math.sin(t)).toFixed(2)}"/>`;
  });
  return `<circle cx="${cx}" cy="${cy.toFixed(2)}" r="${hub}" stroke="none"/>${bars.join('')}`;
}

/** One file at `size` pixels. */
export function iconSvg(size, spec = FILES[1]) {
  const small = size <= 24;
  const tray = !spec.tile;
  // Small and tray icons get a bigger, bolder spark so it still reads at 16 px.
  const radius = tray ? (small ? 124 : 118) : small ? 96 : 84;
  const width = radius * (small ? 0.21 : 0.18);
  const hub = radius * 0.2;
  const soft = (small ? 1.6 : 2.6) * (radius / 84);
  const defs = [
    // Blur, then cut the blur off sharply: the bars keep their shape and the corners where
    // they meet fill in round (Slick's # has the same soft inside corners).
    `<filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${soft.toFixed(2)}"/>` +
      '<feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 18 -8.5"/></filter>',
    `<mask id="spark" maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256"><g filter="url(#soft)" fill="#fff" stroke="#fff" stroke-width="${width.toFixed(2)}" stroke-linecap="round">${rays({ radius, width, hub })}</g></mask>`,
  ];
  let ink = spec.glyph;
  if (spec.glyph === 'pride') {
    const n = PRIDE.length;
    const stops = PRIDE.flatMap((c, i) => [`<stop offset="${i / n}" stop-color="${c}"/>`, `<stop offset="${(i + 1) / n}" stop-color="${c}"/>`]);
    const [top, bottom] = [128 - radius, 128 + radius];
    defs.push(`<linearGradient id="pride" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${bottom}">${stops.join('')}</linearGradient>`);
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
  <rect width="256" height="256" fill="${ink}" mask="url(#spark)"/>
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
