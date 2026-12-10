// Finding and politely closing the official Claude app (Windows), for the switch back to
// Claudia after a background repair. Closing goes through Windows' Restart Manager, the
// same "please close" installers use: Claude gets a session-end event and quits through
// its own quit path. Nothing is ever force-killed; if Claude says no, it stays open.

import { spawn } from 'node:child_process';
import path from 'node:path';
import type { ClaudeInstall } from './claudeFinder.ts';
import { log } from './log.ts';

const psQuote = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** The exe(s) official Claude runs as. Only processes started from these count. */
export function officialExes(claude: ClaudeInstall | null): string[] {
  if (!claude?.exe || process.platform !== 'win32') return [];
  return [path.resolve(claude.exe)];
}

// Claude's main process: its exe, without Chromium's --type= (renderers, GPU, utilities).
const FIND_MAIN = (exes: string[]) => `
$exes = @(${exes.map(psQuote).join(', ')})
$main = @(Get-CimInstance Win32_Process -Filter "Name = 'claude.exe'" -ErrorAction SilentlyContinue | Where-Object {
  $_.ExecutablePath -and ($exes -contains $_.ExecutablePath) -and ($_.CommandLine -notmatch '--type=')
})
`;

/** C# for Restart Manager: asks the given processes to close, never forces. */
export const RESTART_MANAGER_CS = `
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
public static class ClaudiaRm {
  [StructLayout(LayoutKind.Sequential)]
  public struct RM_UNIQUE_PROCESS { public int dwProcessId; public System.Runtime.InteropServices.ComTypes.FILETIME ProcessStartTime; }
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)] static extern int RmStartSession(out uint handle, int flags, StringBuilder key);
  [DllImport("rstrtmgr.dll")] static extern int RmEndSession(uint handle);
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)]
  static extern int RmRegisterResources(uint handle, uint nFiles, string[] files, uint nApps, [In] RM_UNIQUE_PROCESS[] apps, uint nServices, string[] services);
  [DllImport("rstrtmgr.dll")] static extern int RmShutdown(uint handle, uint flags, IntPtr status);
  public static int Close(int[] pids) {
    var apps = new RM_UNIQUE_PROCESS[pids.Length];
    for (int i = 0; i < pids.Length; i++) {
      long ft = Process.GetProcessById(pids[i]).StartTime.ToFileTime();
      apps[i].dwProcessId = pids[i];
      apps[i].ProcessStartTime.dwLowDateTime = (int)(ft & 0xFFFFFFFF);
      apps[i].ProcessStartTime.dwHighDateTime = (int)(ft >> 32);
    }
    uint h; var key = new StringBuilder(64);
    int r = RmStartSession(out h, 0, key);
    if (r != 0) return r;
    try {
      r = RmRegisterResources(h, 0, null, (uint)apps.Length, apps, 0, null);
      if (r != 0) return r;
      return RmShutdown(h, 0, IntPtr.Zero); // 0 = ask nicely; RmForceShutdown is never used
    } finally { RmEndSession(h); }
  }
}
`;

/** Runs a PowerShell snippet hidden and returns what it printed. */
function powershell(script: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve) => {
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const encoded = Buffer.from(`$ErrorActionPreference = 'Stop'\n${script}`, 'utf16le').toString('base64');
    let out = '';
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { windowsHide: true });
    } catch (e) {
      log.warn('could not run PowerShell:', e);
      return resolve('');
    }
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout?.on('data', (d) => (out += d));
    child.stderr?.on('data', (d) => log.warn('PowerShell:', String(d).trim().slice(0, 500)));
    child.on('error', (e) => log.warn('PowerShell failed:', e));
    child.on('close', () => {
      clearTimeout(timer);
      resolve(out.trim());
    });
  });
}

/** Is the official Claude running? (false off Windows) */
export async function officialRunning(exes: string[]): Promise<boolean> {
  if (process.platform !== 'win32' || !exes.length) return false;
  const out = await powershell(`${FIND_MAIN(exes)}\n$main.Count`, 30_000);
  return Number(out) > 0;
}

/**
 * Asks the official Claude to quit and waits up to waitMs for it to be gone.
 * Returns true when it's closed (or wasn't running).
 */
export async function closeOfficial(exes: string[], waitMs = 30_000): Promise<boolean> {
  if (process.platform !== 'win32' || !exes.length) return true;
  const out = await powershell(
    `${FIND_MAIN(exes)}
if ($main.Count -eq 0) { 'none'; return }
Add-Type -TypeDefinition @'
${RESTART_MANAGER_CS}
'@
[ClaudiaRm]::Close([int[]]@($main | ForEach-Object { [int]$_.ProcessId }))`,
    60_000,
  );
  log.info(`asked the official Claude to close (Restart Manager: ${out || 'no answer'})`);
  if (out === 'none') return true;
  const end = Date.now() + waitMs;
  while (Date.now() < end) {
    if (!(await officialRunning(exes))) return true;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}
