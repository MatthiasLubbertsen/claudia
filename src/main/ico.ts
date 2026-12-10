// Writes .ico files from PNG images. Windows (Vista and later) reads PNG images in an .ico
// at any size, and an .ico lets Windows pick a crisp size for each place: 16 or 24 px in
// the tray, 32 or 48 on the taskbar, 256 for big Explorer views.

/** Sizes Windows asks for at the usual display scales. */
export const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256] as const;

export function icoFromPngs(images: { size: number; png: Uint8Array }[]): Buffer {
  const sorted = [...images].sort((a, b) => a.size - b.size);
  const header = Buffer.alloc(6 + 16 * sorted.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // 1 = icon
  header.writeUInt16LE(sorted.length, 4);
  let offset = header.length;
  sorted.forEach(({ size, png }, n) => {
    const e = 6 + n * 16;
    header[e] = size >= 256 ? 0 : size; // 0 means 256
    header[e + 1] = size >= 256 ? 0 : size;
    header.writeUInt16LE(1, e + 4); // planes
    header.writeUInt16LE(32, e + 6); // bits per pixel
    header.writeUInt32LE(png.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...sorted.map((i) => Buffer.from(i.png))]);
}

/** The pixel sizes in an .ico, or null if it isn't one. */
export function icoSizes(data: Uint8Array): number[] | null {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (b.length < 6 || b.readUInt16LE(0) !== 0 || b.readUInt16LE(2) !== 1) return null;
  const count = b.readUInt16LE(4);
  if (b.length < 6 + count * 16) return null;
  const sizes: number[] = [];
  for (let n = 0; n < count; n++) {
    const e = 6 + n * 16;
    const length = b.readUInt32LE(e + 8);
    const at = b.readUInt32LE(e + 12);
    if (at + length > b.length) return null;
    sizes.push(b[e] || 256);
  }
  return sizes;
}

/** An image the size of `size` from Electron's nativeImage (or anything shaped like it). */
export type Resizable = {
  resize(o: { width: number; height: number; quality?: 'good' | 'better' | 'best' }): { toPNG(): Uint8Array };
  getSize(): { width: number; height: number };
};

/** Every ICO_SIZES size of `image` (square images only look right). */
export function icoFromImage(image: Resizable): Buffer {
  return icoFromPngs(
    ICO_SIZES.map((size) => ({ size, png: image.resize({ width: size, height: size, quality: 'best' }).toPNG() })),
  );
}
