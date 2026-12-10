// Electron's fuses: one-byte switches baked into the exe, read once at startup. Stock
// electron.exe ships with the permissive defaults; the official claude.exe turns these
// off (and cookie encryption on), and Claudia.exe now does the same.
// Layout (same as @electron/fuses): the sentinel, a version byte (1), a length byte,
// then one byte per fuse: '0' off, '1' on, 'r' removed.

const SENTINEL = new TextEncoder().encode('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX');
const OFF = 0x30;
const ON = 0x31;
const REMOVED = 0x72;

export const FUSES = {
  RunAsNode: 0,
  EnableCookieEncryption: 1,
  EnableNodeOptionsEnvironmentVariable: 2,
  EnableNodeCliInspectArguments: 3,
} as const;
export type FuseName = keyof typeof FUSES;

/** What Claudia.exe gets: the same as the official Claude for these four. */
export const CLAUDIA_FUSES: Record<FuseName, boolean> = {
  RunAsNode: false,
  EnableCookieEncryption: true,
  EnableNodeOptionsEnvironmentVariable: false,
  EnableNodeCliInspectArguments: false,
};

function findSentinels(data: Uint8Array): number[] {
  const found: number[] = [];
  const first = SENTINEL[0]!;
  outer: for (let i = data.indexOf(first); i !== -1 && i <= data.length - SENTINEL.length; i = data.indexOf(first, i + 1)) {
    for (let j = 1; j < SENTINEL.length; j++) if (data[i + j] !== SENTINEL[j]) continue outer;
    found.push(i);
  }
  return found;
}

function wire(data: Uint8Array): { at: number; length: number } {
  const s = findSentinels(data);
  if (s.length !== 1) throw new Error(s.length ? `found ${s.length} fuse wires, expected 1` : 'no fuse wire in this exe (Electron 12 or newer has one)');
  const head = s[0]! + SENTINEL.length;
  if (data[head] !== 1) throw new Error(`unknown fuse wire version ${data[head]}`);
  return { at: head + 2, length: data[head + 1]! };
}

/** The four fuses: true on, false off, null removed or missing. */
export function readFuses(data: Uint8Array): Record<FuseName, boolean | null> {
  const w = wire(data);
  const out = {} as Record<FuseName, boolean | null>;
  for (const [name, i] of Object.entries(FUSES) as [FuseName, number][]) {
    const b = i < w.length ? data[w.at + i] : undefined;
    out[name] = b === ON ? true : b === OFF ? false : null;
  }
  return out;
}

/** Sets fuses in place. Removed fuses are left alone. */
export function setFuses(data: Uint8Array, want: Partial<Record<FuseName, boolean>>): void {
  const w = wire(data);
  for (const [name, value] of Object.entries(want) as [FuseName, boolean][]) {
    const i = FUSES[name];
    if (i >= w.length || data[w.at + i] === REMOVED) continue;
    data[w.at + i] = value ? ON : OFF;
  }
}
