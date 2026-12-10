// Windows: a pinned taskbar button, the Start menu and the desktop show their shortcut's
// icon, not the running app's. When Claudia's icon changes (App Icon plugin, or Windows
// switching between light and dark), its shortcuts are pointed at a copy of the new icon.
//
// Only shortcuts that start Claudia.exe itself, with no arguments, are touched. Their
// taskbar ID is set again after saving, so a pinned Claudia stays one button with the
// running one.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { log } from './log.ts';
import { CLAUDIA_AUMID } from './patch.ts';
import { paths } from './paths.ts';
import { powershell, psString } from './powershell.ts';

const DELAY_MS = 4000;
/** Not while Claude is still starting up. */
const FIRST_RUN_AFTER_MS = 20_000;
const started = Date.now();

/** The PowerShell that points every Claudia shortcut at `ico`. Prints {"changed":n,"failed":n}. */
export function shortcutScript(exe: string, ico: string, appId: string): string {
  return `
$exe = ${psString(exe)}; $icon = ${psString(ico)}; $id = ${psString(appId)}
function Set-AppId([string]$lnk) {
  if (-not ('ClaudiaShortcut' -as [type])) {
    Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
[StructLayout(LayoutKind.Sequential, Pack = 4)] public struct ClaudiaPropKey { public Guid fmtid; public uint pid; }
[StructLayout(LayoutKind.Explicit)] public struct ClaudiaPropVariant { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public IntPtr p; }
[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IClaudiaPropertyStore {
  int GetCount(out uint c); int GetAt(uint i, out ClaudiaPropKey k); int GetValue(ref ClaudiaPropKey k, out ClaudiaPropVariant v);
  int SetValue(ref ClaudiaPropKey k, ref ClaudiaPropVariant v); int Commit();
}
public static class ClaudiaShortcut {
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHGetPropertyStoreFromParsingName(string path, IntPtr pbc, int flags, ref Guid riid, out IClaudiaPropertyStore ps);
  public static void SetAppId(string path, string id) {
    Guid iid = typeof(IClaudiaPropertyStore).GUID; IClaudiaPropertyStore ps;
    SHGetPropertyStoreFromParsingName(path, IntPtr.Zero, 2, ref iid, out ps);
    var key = new ClaudiaPropKey { fmtid = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), pid = 5 };
    var pv = new ClaudiaPropVariant { vt = 31, p = Marshal.StringToCoTaskMemUni(id) };
    try { Marshal.ThrowExceptionForHR(ps.SetValue(ref key, ref pv)); Marshal.ThrowExceptionForHR(ps.Commit()); }
    finally { Marshal.FreeCoTaskMem(pv.p); Marshal.ReleaseComObject(ps); }
  }
}
'@
  }
  [ClaudiaShortcut]::SetAppId($lnk, $id)
}
$pinned = Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned'
$places = @(
  @([Environment]::GetFolderPath('DesktopDirectory'), $false),
  @([Environment]::GetFolderPath('Programs'), $true),
  @((Join-Path $pinned 'TaskBar'), $false),
  @((Join-Path $pinned 'StartMenu'), $false)
)
$ws = New-Object -ComObject WScript.Shell
$changed = 0; $failed = 0
foreach ($place in $places) {
  $dir = $place[0]; $deep = [bool]$place[1]
  if (-not $dir -or -not (Test-Path -LiteralPath $dir)) { continue }
  foreach ($f in @(Get-ChildItem -LiteralPath $dir -Filter *.lnk -File -Recurse:$deep -ErrorAction SilentlyContinue)) {
    try {
      $sc = $ws.CreateShortcut($f.FullName)
      if ($sc.TargetPath -ne $exe -or $sc.Arguments) { continue }
      if ($sc.IconLocation -eq "$icon,0") { continue }
      $sc.IconLocation = "$icon,0"
      $sc.Save()
      try { Set-AppId $f.FullName } catch {}
      $changed++
    } catch { $failed++ }
  }
}
if ($changed -gt 0) {
  # Tells Explorer to drop its cached icons, so the new one shows without a restart.
  try { Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\\ie4uinit.exe') -ArgumentList '-show' -WindowStyle Hidden -Wait } catch {}
}
'{"changed":' + $changed + ',"failed":' + $failed + '}'
`;
}

/** The script's last line, or null when it didn't get that far. */
export function parseShortcutResult(out: string): { changed: number; failed: number } | null {
  const last = out.trim().split(/\r?\n/).pop() ?? '';
  try {
    const r = JSON.parse(last) as { changed?: unknown; failed?: unknown };
    if (typeof r?.changed !== 'number' || typeof r.failed !== 'number') return null;
    return { changed: r.changed, failed: r.failed };
  } catch {
    return null;
  }
}

type Marker = { icon: string; installedAt: string };

const iconsDir = () => path.join(paths.home, 'icons');
const markerFile = () => path.join(iconsDir(), 'shortcuts.json');

/** When install.ps1 last ran: it makes the shortcuts again, with its own icon. */
function installedAt(): string {
  try {
    const text = fs.readFileSync(path.join(path.dirname(process.execPath), 'claudia-install.json'), 'utf8').replace(/^﻿/, '');
    return String(JSON.parse(text).installedAt ?? '');
  } catch {
    return '';
  }
}

function readMarker(): Marker | null {
  try {
    return JSON.parse(fs.readFileSync(markerFile(), 'utf8')) as Marker;
  } catch {
    return null;
  }
}

/** A copy of `ico` that stays put (Claudia's own folder can change with updates), named after its contents. */
function stableCopy(ico: string): string {
  const data = fs.readFileSync(ico);
  const file = path.join(iconsDir(), `app-${crypto.createHash('sha1').update(data).digest('hex').slice(0, 10)}.ico`);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(iconsDir(), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, data);
    fs.renameSync(`${file}.tmp`, file);
  }
  return file;
}

let timer: NodeJS.Timeout | null = null;
let wanted = '';
let running = false;

async function sync() {
  timer = null;
  if (running) return void schedule();
  const ico = wanted;
  let target: string;
  try {
    target = stableCopy(ico);
  } catch (e) {
    return log.warn('could not copy the icon for shortcuts:', e);
  }
  const marker: Marker = { icon: path.basename(target), installedAt: installedAt() };
  const before = readMarker();
  if (before && before.icon === marker.icon && before.installedAt === marker.installedAt) return;
  running = true;
  try {
    const out = await powershell(shortcutScript(process.execPath, target, CLAUDIA_AUMID), 90_000);
    const result = parseShortcutResult(out);
    if (!result) {
      // PowerShell didn't run, timed out or broke before the end: try again next start.
      return log.warn(`shortcut icons: no result from PowerShell (${JSON.stringify(out.slice(-200))}); will retry`);
    }
    log.info(`shortcut icons: ${result.changed} changed, ${result.failed} failed → ${marker.icon}`);
    if (result.failed === 0) {
      fs.writeFileSync(markerFile(), JSON.stringify(marker));
      // Older copies no shortcut points at any more.
      for (const f of fs.readdirSync(iconsDir())) {
        if (/^app-[0-9a-f]+\.ico$/.test(f) && f !== marker.icon) fs.rmSync(path.join(iconsDir(), f), { force: true });
      }
    }
  } catch (e) {
    log.warn('could not update shortcut icons:', e);
  } finally {
    running = false;
  }
}

function schedule() {
  if (timer) clearTimeout(timer);
  const wait = Math.max(DELAY_MS, FIRST_RUN_AFTER_MS - (Date.now() - started));
  timer = setTimeout(() => void sync(), wait);
  timer.unref();
}

/** Points Claudia's shortcuts at `ico` soon (Windows, installed Claudia.exe only). */
export function scheduleShortcutIcons(ico: string) {
  if (process.platform !== 'win32' || path.basename(process.execPath).toLowerCase() !== 'claudia.exe') return;
  if (ico === wanted && timer) return;
  wanted = ico;
  schedule();
}
