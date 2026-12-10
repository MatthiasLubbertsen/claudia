#Requires -Version 5.1
<#
  Claudia installer for Windows. Modeled on Slick's install.ps1 (github.com/3kh0/slick, GPL-3).

  Install / update (run from the Claudia folder):
    powershell -ExecutionPolicy Bypass -File install.ps1
  Options:
    -NoLinks          leave claude:// links with the official Claude app
    -Repair           re-fetch the Electron that matches Claude (after a Claude update);
                      works from the installed copy, no Claudia folder needed
    -RestoreHandler   give claude:// links back to the official Claude app
    -Uninstall        remove Claudia (keeps your settings and login; add -Purge to wipe them)
    -Target <dir>     install somewhere else (default %LOCALAPPDATA%\Claudia; when this
                      script is the installed copy, the folder it's in). The folder
                      has to be empty, missing or an earlier Claudia: nothing else is
                      ever moved or deleted.
    -NoLaunch         don't start Claudia at the end
    -Background       (with -Repair; Claudia uses this) repair without a window, then start
                      Claudia's "Claudia is fixed" notice instead of Claudia itself

  What it does: finds Claude, downloads the exact Electron release Claude was built
  with (checked against Electron's published SHA-256 sums), renames electron.exe to
  Claudia.exe, puts Claudia's app next to it, adds shortcuts and (unless -NoLinks)
  makes Claudia open claude:// links. Claude itself is never modified.
#>
[CmdletBinding()]
param(
  [switch]$Uninstall,
  [switch]$Purge,
  [switch]$RestoreHandler,
  [switch]$NoLinks,
  [switch]$Repair,
  [switch]$NoLaunch,
  [switch]$Background,
  [string]$Target,
  # For unusual installs: the folder that holds Claude's app.asar.
  [string]$ClaudeResources
)

try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
$ScriptPath = $PSCommandPath
$ScriptDir = $PSScriptRoot
# The installed copy of this script (next to Claudia.exe) works on the folder it's in, so
# Repair, uninstalling from Windows Settings and Claudia's own background repair all
# find a Claudia installed with -Target, even from shortcuts made before -Target was passed.
if (-not $Target) {
  $Target = if ($ScriptDir -and (Test-Path -LiteralPath (Join-Path $ScriptDir 'claudia-install.json'))) { $ScriptDir } else { Join-Path $env:LOCALAPPDATA 'Claudia' }
}
$Target = [IO.Path]::GetFullPath($Target).TrimEnd('\')
$DataDir = Join-Path $env:APPDATA 'Claudia'
$CacheDir = Join-Path $env:LOCALAPPDATA 'Claudia-cache'
$AppUserModelId = 'Claudia.Claudia'
$ProgId = 'Claudia.claude'
$MsixPublisherId = 'pzs8sxrjxfjjc'

function Step($m) { Write-Host '==> ' -ForegroundColor Magenta -NoNewline; Write-Host $m -ForegroundColor White }
function Info($m) { Write-Host "    $m" }
function Warn($m) { Write-Host "    warning: $m" -ForegroundColor Yellow }
function Die($m)  { $e = [Exception]::new($m); $e.Data['ClaudiaDie'] = $true; throw $e }

function Test-OwnWindow {
  try {
    if ($Host.Name -ne 'ConsoleHost' -or -not [Environment]::UserInteractive -or [Console]::IsInputRedirected) { return $false }
    $hostArgs = @([Environment]::GetCommandLineArgs() | Select-Object -Skip 1)
    if ($hostArgs -match '^[-/](noe|noni)') { return $false }
    return [bool]($hostArgs | Where-Object { $_ -notmatch '^[-/]' -or $_ -match '^[-/](c|com\w*|f|fi\w*|e|ec|enc\w*)$' })
  } catch { return $false }
}

function Get-File([string]$url, [string]$dest, [string]$label) {
  $ProgressPreference = 'Continue'
  $resp = $null; $stream = $null; $out = $null
  $tmp = "$dest.part"
  try {
    $req = [System.Net.HttpWebRequest][System.Net.WebRequest]::Create($url)
    $req.UserAgent = 'claudia-install'
    $req.AllowAutoRedirect = $true
    $resp = $req.GetResponse()
    $total = $resp.ContentLength
    $stream = $resp.GetResponseStream()
    $out = [System.IO.File]::Create($tmp)
    $buffer = New-Object byte[] 1048576
    $read = 0L
    while (($n = $stream.Read($buffer, 0, $buffer.Length)) -gt 0) {
      $out.Write($buffer, 0, $n)
      $read += $n
      if ($total -gt 0) {
        Write-Progress -Activity $label -Status ('{0:N1} / {1:N1} MB' -f ($read / 1MB), ($total / 1MB)) -PercentComplete ([int](($read / $total) * 100))
      }
    }
  } finally {
    Write-Progress -Activity $label -Completed
    if ($out) { $out.Close() }
    if ($stream) { $stream.Close() }
    if ($resp) { $resp.Close() }
  }
  Move-Item -Force $tmp $dest
}

# A folder an earlier install.ps1 made: the only kind -Uninstall deletes or an install replaces.
function Test-ClaudiaFolder([string]$dir) {
  if (-not (Test-Path -LiteralPath $dir -PathType Container)) { return $false }
  if (Test-Path -LiteralPath (Join-Path $dir 'claudia-install.json')) { return $true }
  (Test-Path -LiteralPath (Join-Path $dir 'Claudia.exe')) -and (Test-Path -LiteralPath (Join-Path $dir 'resources\app\main.js'))
}

# -Target must be missing, empty or Claudia's own; never a folder with other things in it.
function Assert-InstallTarget {
  if (-not (Test-Path -LiteralPath $Target)) { return }
  if (-not (Test-Path -LiteralPath $Target -PathType Container)) { Die "$Target is a file, not a folder" }
  if (Test-ClaudiaFolder $Target) { return }
  if (@(Get-ChildItem -LiteralPath $Target -Force -EA SilentlyContinue).Count -eq 0) { return }
  Die "$Target already has other files in it and isn't a Claudia folder. Pick an empty or new folder with -Target; Claudia replaces everything in the folder it's installed to."
}

function Reg([string]$key, [hashtable]$vals) {
  New-Item $key -Force | Out-Null
  foreach ($n in $vals.Keys) { Set-ItemProperty $key $n $vals[$n] }
}

# ---------------------------------------------------------------- finding Claude

function Get-PEArch([string]$exe) {
  try {
    $fs = [IO.File]::OpenRead($exe); $br = New-Object IO.BinaryReader($fs)
    $fs.Position = 0x3C; $fs.Position = $br.ReadInt32() + 4
    $m = $br.ReadUInt16(); $br.Close(); $fs.Close()
    switch ($m) { 0x8664 { 'x64' } 0xAA64 { 'arm64' } default { '' } }
  } catch { '' }
}

function ConvertTo-Version([string]$s) {
  try { [version]($s -replace '[^\d.].*$', '') } catch { [version]'0.0' }
}

function New-ClaudeInfo([string]$kind, [string]$resources, [string]$exe, [string]$version) {
  [pscustomobject]@{ Kind = $kind; Resources = $resources; Exe = $exe; Version = $version }
}

function Find-ClaudeMsix {
  $found = @()
  $bases = @(
    @{ Key = 'HKCU:\Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\Repository\Packages'; Value = 'PackageRootFolder' },
    @{ Key = 'HKLM:\SOFTWARE\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\PackageRepository\Packages'; Value = 'Path' }
  )
  foreach ($b in $bases) {
    try {
      Get-ChildItem $b.Key -EA Stop | Where-Object { $_.PSChildName -match "^Claude_([\d.]+)_[^_]*__$MsixPublisherId$" } | ForEach-Object {
        $ver = ($_.PSChildName -split '_')[1]
        try {
          $root = (Get-ItemProperty $_.PSPath -Name $b.Value -EA Stop).($b.Value)
          $res = Join-Path $root 'app\resources'
          if (Test-Path (Join-Path $res 'app.asar')) { $found += New-ClaudeInfo 'msix' $res (Join-Path $root 'app\claude.exe') $ver }
        } catch {}
      }
    } catch {}
  }
  if (-not $found) {
    try {
      Get-AppxPackage -Name 'Claude' -EA Stop | Where-Object { $_.PublisherId -eq $MsixPublisherId } | ForEach-Object {
        $res = Join-Path $_.InstallLocation 'app\resources'
        if (Test-Path (Join-Path $res 'app.asar')) { $found += New-ClaudeInfo 'msix' $res (Join-Path $_.InstallLocation 'app\claude.exe') "$($_.Version)" }
      }
    } catch {}
  }
  $want = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { '_arm64_' } else { '_x64_' }
  $found | Sort-Object @{ Expression = { $_.Resources -match $want }; Descending = $true }, @{ Expression = { ConvertTo-Version $_.Version }; Descending = $true } | Select-Object -First 1
}

function Find-ClaudeSquirrel {
  $base = Join-Path $env:LOCALAPPDATA 'AnthropicClaude'
  if (-not (Test-Path $base)) { return $null }
  Get-ChildItem $base -Directory -Filter 'app-*' -EA SilentlyContinue |
    Sort-Object { ConvertTo-Version ($_.Name -replace '^app-', '') } -Descending |
    Where-Object { Test-Path (Join-Path $_.FullName 'resources\app.asar') } |
    Select-Object -First 1 |
    ForEach-Object { New-ClaudeInfo 'squirrel' (Join-Path $_.FullName 'resources') (Join-Path $_.FullName 'claude.exe') ($_.Name -replace '^app-', '') }
}

function Find-Claude {
  if ($ClaudeResources) {
    if (-not (Test-Path (Join-Path $ClaudeResources 'app.asar'))) { Die "no app.asar in $ClaudeResources" }
    $exe = Get-ChildItem (Split-Path $ClaudeResources) -Filter 'claude.exe' -EA SilentlyContinue | Select-Object -First 1
    return New-ClaudeInfo 'override' $ClaudeResources $(if ($exe) { $exe.FullName } else { '' }) ''
  }
  $msix = Find-ClaudeMsix
  $sq = Find-ClaudeSquirrel
  # Same rule as Claudia itself: both can exist while Claude moves to MSIX; use the newer.
  if ($msix -and $sq) {
    if ((ConvertTo-Version $sq.Version) -gt (ConvertTo-Version $msix.Version)) { return $sq } else { return $msix }
  }
  if ($msix) { return $msix }
  return $sq
}

# Claude's Electron version: Electron's `version` file if Claude ships it, else the
# "Electron/x.y.z" user-agent string inside claude.exe.
function Get-ElectronVersion($claude) {
  $dir = Split-Path $claude.Resources
  $vf = Join-Path $dir 'version'
  if (Test-Path $vf) {
    $v = (Get-Content $vf -Raw -EA SilentlyContinue).Trim()
    if ($v -match '^\d+\.\d+\.\d+$') { return $v }
  }
  $exe = $claude.Exe
  if (-not $exe -or -not (Test-Path $exe)) { return '' }
  $latin1 = [Text.Encoding]::GetEncoding(28591)
  $rx = [regex]'Electron/(\d+\.\d+\.\d+)'
  $fs = [IO.File]::OpenRead($exe)
  try {
    $buf = New-Object byte[] (8MB)
    $carry = ''
    while (($n = $fs.Read($buf, 0, $buf.Length)) -gt 0) {
      $text = $carry + $latin1.GetString($buf, 0, $n)
      $m = $rx.Match($text)
      if ($m.Success) { return $m.Groups[1].Value }
      $carry = $text.Substring([Math]::Max(0, $text.Length - 64))
    }
  } finally { $fs.Close() }
  return ''
}

# ---------------------------------------------------------------- Electron runtime

function Get-ElectronZip([string]$version, [string]$arch) {
  New-Item -ItemType Directory -Force $CacheDir | Out-Null
  $name = "electron-v$version-win32-$arch.zip"
  $zip = Join-Path $CacheDir $name
  $base = "https://github.com/electron/electron/releases/download/v$version"
  $sums = Join-Path $CacheDir "SHASUMS256-$version.txt"
  if (-not (Test-Path $sums)) {
    try { Get-File "$base/SHASUMS256.txt" $sums "Electron $version checksums" }
    catch { Die "could not download Electron's checksums ($($_.Exception.Message))" }
  }
  $line = Get-Content $sums | Where-Object { $_ -match "^([0-9a-f]{64}) \*?$([regex]::Escape($name))$" } | Select-Object -First 1
  if (-not $line) { Remove-Item $sums -EA SilentlyContinue; Die "Electron $version has no $name" }
  $want = ($line -split ' ')[0]
  if (Test-Path $zip) {
    if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -eq $want) { Info "using cached $name"; return $zip }
    Remove-Item $zip -Force
  }
  Step "Downloading Electron $version ($arch, about 150 MB)"
  try { Get-File "$base/$name" $zip "Downloading $name" }
  catch { Die "could not download Electron ($($_.Exception.Message))" }
  $got = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
  if ($got -ne $want) {
    Remove-Item $zip -Force -EA SilentlyContinue
    Die "the Electron download doesn't match Electron's published checksum; refusing to install it"
  }
  Info 'checksum OK'
  return $zip
}

# Quotes one argument for a Windows command line (CommandLineToArgvW rules).
function ConvertTo-ProcessArgument([string]$s) {
  if ($s -and $s -notmatch '[\s"]') { return $s }
  '"' + (($s -replace '(\\*)"', '$1$1\"') -replace '(\\+)$', '$1$1') + '"'
}

# Runs an Electron exe as plain Node (ELECTRON_RUN_AS_NODE), without a window. Gives up
# (and kills it) after $timeoutSec, so a hung script or antivirus scan can't freeze the install.
function Invoke-AsNode([string]$exe, [string[]]$arguments, [int]$timeoutSec = 120) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $exe
  $psi.Arguments = (@($arguments) | ForEach-Object { ConvertTo-ProcessArgument $_ }) -join ' '
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.EnvironmentVariables['ELECTRON_RUN_AS_NODE'] = '1'
  $p = [System.Diagnostics.Process]::Start($psi)
  $err = $p.StandardError.ReadToEndAsync()
  $out = $p.StandardOutput.ReadToEndAsync()
  if (-not $p.WaitForExit($timeoutSec * 1000)) {
    try { $p.Kill() } catch {}
    throw "$(Split-Path $exe -Leaf) didn't finish in $timeoutSec seconds"
  }
  $p.WaitForExit() # flushes the output readers
  [pscustomobject]@{ Code = $p.ExitCode; Out = $out.Result.Trim(); Err = $err.Result.Trim() }
}

# Windows names an app after its exe's version info (Task Manager, the "open with"
# picker, the taskbar) and shows the exe's own icon. electron.exe says "Electron", so
# app\brand.js, run by that same exe as Node, writes Claudia.exe with Claudia's name
# and icon. That part is cosmetic: if it goes wrong, Claudia.exe is plain Electron.
#
# Then brand.js sets Claudia.exe's fuses like the official claude.exe: cookie encryption
# on (so the claude.ai login in Claudia's profile is encrypted with Windows' DPAPI), and
# RunAsNode, NODE_OPTIONS and --inspect off. That runs after the as-Node check, which
# needs RunAsNode. Cookie encryption can't be undone: once Claudia stored its cookies
# encrypted, a Claudia.exe without it can't read them and you sign in again.
function New-ClaudiaExe([string]$electronExe, [string]$appDir) {
  $claudiaExe = Join-Path (Split-Path $electronExe) 'Claudia.exe'
  $brandJs = Join-Path $appDir 'brand.js'
  $ico = Join-Path $appDir 'assets\brand\icons\claudia-dark.ico'
  $branded = $false
  if ((Test-Path $brandJs) -and (Test-Path $ico)) {
    try {
      $r = Invoke-AsNode $electronExe @($brandJs, $electronExe, $claudiaExe, $ico)
      if ($r.Code -ne 0 -or -not (Test-Path $claudiaExe)) { throw "$($r.Err) $($r.Out)".Trim() }
      # The edited exe has to start (as Node, so no window) and still be the same Electron.
      $check = Invoke-AsNode $claudiaExe @('-e', 'process.stdout.write(process.versions.electron)')
      if ($check.Code -ne 0 -or -not $check.Out) { throw "the renamed exe didn't start: $($check.Err)".Trim() }
      $branded = $true
      Info 'gave Claudia.exe its own name and icon'
    } catch {
      Warn "couldn't give Claudia.exe its own name and icon, so Windows will call it Electron ($($_.Exception.Message))"
      Remove-Item $claudiaExe -Force -EA SilentlyContinue
    }
  }
  if (-not $branded) { Copy-Item $electronExe $claudiaExe -Force }
  if (Test-Path $brandJs) {
    try {
      # Run by electron.exe (still stock), never by the exe it changes.
      $r = Invoke-AsNode $electronExe @($brandJs, '--fuses', $claudiaExe)
      if ($r.Code -ne 0) { throw "$($r.Err) $($r.Out)".Trim() }
      $read = Invoke-AsNode $electronExe @($brandJs, '--read', $claudiaExe)
      $f = ($read.Out | ConvertFrom-Json).fuses
      if (-not $f -or $f.RunAsNode -or -not $f.EnableCookieEncryption -or $f.EnableNodeOptionsEnvironmentVariable -or $f.EnableNodeCliInspectArguments) {
        throw "the fuses didn't stick ($($read.Out))"
      }
      Info 'locked Claudia.exe down like Claude (encrypted cookies; no run-as-Node, NODE_OPTIONS or --inspect)'
    } catch {
      Warn "couldn't set Claudia.exe's fuses, so its login cookie isn't encrypted ($($_.Exception.Message)). If an earlier Claudia had them set, you'll need to sign in to Claude again."
    }
  } else {
    Warn "no brand.js, so Claudia.exe keeps Electron's default fuses (login cookie not encrypted)"
  }
  Remove-Item $electronExe -Force
}

# ---------------------------------------------------------------- Windows integration

function Set-ShortcutAppId([string]$lnk, [string]$id) {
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

function Get-ShellFolder([string]$name, [string]$fallback) {
  try { $p = [Environment]::GetFolderPath($name); if ($p) { return $p } } catch {}
  $fallback
}
$DesktopDir = Get-ShellFolder 'DesktopDirectory' (Join-Path $env:USERPROFILE 'Desktop')
$ProgramsDir = Get-ShellFolder 'Programs' (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs')
$MainShortcuts = @((Join-Path $DesktopDir 'Claudia.lnk'), (Join-Path $ProgramsDir 'Claudia.lnk'))
$RepairShortcut = Join-Path $ProgramsDir 'Repair Claudia (after a Claude update).lnk'

function New-Shortcut([string]$lnk, [string]$exe, [string]$arguments, [string]$icon, [string]$description, [string]$appId) {
  try {
    New-Item -ItemType Directory -Force (Split-Path $lnk) | Out-Null
    $ws = New-Object -ComObject WScript.Shell
    $sc = $ws.CreateShortcut($lnk)
    $sc.TargetPath = $exe
    if ($arguments) { $sc.Arguments = $arguments }
    $sc.WorkingDirectory = $Target
    $sc.Description = $description
    if ($icon -and (Test-Path $icon)) { $sc.IconLocation = "$icon,0" }
    $sc.Save()
    if ($appId) {
      # Same ID Claudia gives its windows, so a pinned shortcut and the running app share one taskbar button.
      try { Set-ShortcutAppId $lnk $appId } catch { Warn "could not set the taskbar ID on $lnk ($($_.Exception.Message))" }
    }
    Info $lnk
  } catch { Warn "could not create $lnk ($($_.Exception.Message))" }
}

$MuiCache = 'HKCU:\Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache'

function Clear-NameCache([string]$exe) {
  Remove-ItemProperty $MuiCache -Name "$exe.FriendlyAppName", "$exe.ApplicationCompany" -EA SilentlyContinue
}

function Register-Links([string]$exe, [string]$icon) {
  $cmd = "`"$exe`" `"--`" `"%1`""
  $iconRes = if ($icon -and (Test-Path $icon)) { $icon } else { "$exe,0" }
  Reg "HKCU:\Software\Classes\$ProgId" @{ '(default)' = 'Claude link (Claudia)'; 'URL Protocol' = '' }
  Reg "HKCU:\Software\Classes\$ProgId\DefaultIcon" @{ '(default)' = $iconRes }
  # The name and icon Windows shows for Claudia when it asks which app opens a link.
  Reg "HKCU:\Software\Classes\$ProgId\Application" @{
    ApplicationName = 'Claudia'; ApplicationDescription = 'Claude Desktop with themes and plugins'
    ApplicationIcon = $iconRes; AppUserModelID = $AppUserModelId
  }
  Reg 'HKCU:\Software\Classes\Applications\Claudia.exe' @{ FriendlyAppName = 'Claudia' }
  Reg "HKCU:\Software\Classes\$ProgId\shell\open\command" @{ '(default)' = $cmd }
  Reg 'HKCU:\Software\Claudia\Capabilities' @{ ApplicationName = 'Claudia'; ApplicationDescription = 'Claude Desktop with themes and plugins' }
  Reg 'HKCU:\Software\Claudia\Capabilities\URLAssociations' @{ claude = $ProgId }
  Reg 'HKCU:\Software\RegisteredApplications' @{ Claudia = 'Software\Claudia\Capabilities' }
  New-Item 'HKCU:\Software\Classes\claude\OpenWithProgids' -Force | Out-Null
  New-ItemProperty 'HKCU:\Software\Classes\claude\OpenWithProgids' -Name $ProgId -PropertyType None -Value ([byte[]]@()) -Force | Out-Null
  Reg 'HKCU:\Software\Classes\claude' @{ '(default)' = 'URL:Claude (Claudia)'; 'URL Protocol' = '' }
  Reg 'HKCU:\Software\Classes\claude\DefaultIcon' @{ '(default)' = $iconRes }
  Reg 'HKCU:\Software\Classes\claude\shell\open\command' @{ '(default)' = $cmd }
  & ie4uinit.exe -show 2>$null
}

function Unregister-Links {
  Remove-Item "HKCU:\Software\Classes\$ProgId", 'HKCU:\Software\Claudia', 'HKCU:\Software\Classes\Applications\Claudia.exe' -Recurse -Force -EA SilentlyContinue
  Remove-ItemProperty 'HKCU:\Software\RegisteredApplications' -Name Claudia -EA SilentlyContinue
  Remove-ItemProperty 'HKCU:\Software\Classes\claude\OpenWithProgids' -Name $ProgId -EA SilentlyContinue
}

# Gives claude:// back to the official app. The Store (MSIX) app registers it through
# its package, so removing our per-user key is enough; the classic installer's entry
# is written back pointing at Claude's own launcher.
function Restore-OfficialLinks {
  $cmdKey = 'HKCU:\Software\Classes\claude\shell\open\command'
  $current = try { (Get-ItemProperty $cmdKey -EA Stop).'(default)' } catch { '' }
  if ($current -and $current -notmatch '(?i)claudia\.exe') { return $true } # not ours; leave it
  $claude = try { Find-Claude } catch { $null }
  $launcher = Join-Path $env:LOCALAPPDATA 'AnthropicClaude\claude.exe'
  if ($claude -and $claude.Kind -eq 'squirrel') {
    $exe = if (Test-Path $launcher) { $launcher } else { $claude.Exe }
    Reg 'HKCU:\Software\Classes\claude' @{ '(default)' = 'URL:Claude'; 'URL Protocol' = '' }
    Reg 'HKCU:\Software\Classes\claude\DefaultIcon' @{ '(default)' = "`"$exe`",0" }
    Reg $cmdKey @{ '(default)' = "`"$exe`" `"--`" `"%1`"" }
  } else {
    Remove-Item 'HKCU:\Software\Classes\claude' -Recurse -Force -EA SilentlyContinue
  }
  & ie4uinit.exe -show 2>$null
  return [bool]$claude
}

# Tells Claudia who owns claude:// (shown and changeable in Claudia Settings).
function Set-LinkSetting([bool]$own) {
  $file = Join-Path $DataDir 'settings.json'
  $obj = $null
  if (Test-Path $file) {
    try { $obj = Get-Content $file -Raw | ConvertFrom-Json } catch { Warn "settings.json didn't parse; leaving it alone"; return }
  }
  if (-not $obj) { $obj = [pscustomobject]@{ plugins = [pscustomobject]@{} } }
  if (-not $obj.PSObject.Properties['loader']) { $obj | Add-Member -NotePropertyName loader -NotePropertyValue ([pscustomobject]@{}) }
  $obj.loader | Add-Member -NotePropertyName ownClaudeLinks -NotePropertyValue $own -Force
  New-Item -ItemType Directory -Force $DataDir | Out-Null
  $tmp = "$file.tmp"
  ($obj | ConvertTo-Json -Depth 32) | Set-Content -Path $tmp -Encoding UTF8
  Move-Item -Force $tmp $file
}

$UninstallKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Claudia'

function Register-Uninstaller([string]$exe, [string]$icon, [string]$version) {
  $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $script = Join-Path $Target 'install.ps1'
  Reg $UninstallKey @{
    DisplayName = 'Claudia (Claude Desktop mod)'
    DisplayVersion = $version
    Publisher = 'Claudia (unofficial, not by Anthropic)'
    InstallLocation = $Target
    DisplayIcon = $(if ($icon -and (Test-Path $icon)) { $icon } else { "$exe,0" })
    UninstallString = "`"$ps`" -NoProfile -ExecutionPolicy Bypass -File `"$script`" -Uninstall -Target `"$Target`""
    NoModify = 1
    NoRepair = 1
  }
}

function Stop-Claudia {
  $dir = [IO.Path]::GetFullPath($Target).TrimEnd('\') + '\'
  $procs = @(Get-Process Claudia -EA SilentlyContinue | Where-Object {
      try { $_.Path -and [IO.Path]::GetFullPath($_.Path).StartsWith($dir, [StringComparison]::OrdinalIgnoreCase) } catch { $false }
    })
  if ($procs) {
    Info 'closing Claudia'
    $procs | Stop-Process -Force -EA SilentlyContinue
    Start-Sleep -Milliseconds 800
  }
}

# ---------------------------------------------------------------- background repair

# What Claudia's "Claudia is fixed" notice reads (src/main/readyMode.ts).
function Write-RepairResult([bool]$ok, [string]$message) {
  try {
    New-Item -ItemType Directory -Force $DataDir | Out-Null
    @{ ok = $ok; message = $message; at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() } |
      ConvertTo-Json | Set-Content (Join-Path $DataDir 'repair-result.json') -Encoding UTF8
  } catch { Warn "couldn't write the repair result ($($_.Exception.Message))" }
  Remove-Item (Join-Path $DataDir 'repair-running.json') -Force -EA SilentlyContinue
}

# Starts Claudia.exe --claudia-ready: a notification and tray icon, no Claude.
function Start-ClaudiaReady([string]$exe) {
  if (-not $exe -or -not (Test-Path $exe)) { Warn "no $exe to tell you the result"; return }
  $prev = $env:ELECTRON_NO_ATTACH_CONSOLE
  $env:ELECTRON_NO_ATTACH_CONSOLE = '1'
  try { Start-Process $exe -ArgumentList '--claudia-ready' }
  catch { Warn "couldn't start Claudia to tell you ($($_.Exception.Message))" }
  finally { $env:ELECTRON_NO_ATTACH_CONSOLE = $prev }
}

# ---------------------------------------------------------------- commands

function Get-AppSource {
  # A Claudia checkout or download: install.ps1 next to app\main.js.
  if ($ScriptDir -and (Test-Path (Join-Path $ScriptDir 'app\main.js'))) { return (Join-Path $ScriptDir 'app') }
  # The installed copy (Repair): reuse the app that's already there.
  $installed = Join-Path $Target 'resources\app'
  if (Test-Path (Join-Path $installed 'main.js')) { return $installed }
  Die "can't find Claudia's app folder. Run install.ps1 from the Claudia folder (the one that has an 'app' folder in it)."
}

function Install-Claudia {
  Assert-InstallTarget
  Step 'Looking for Claude'
  $claude = Find-Claude
  if (-not $claude) { Die 'Claude Desktop is not installed. Install it from https://claude.ai/download (or the Microsoft Store), start it once, then rerun this.' }
  Info "Claude ($($claude.Kind)) $($claude.Version): $($claude.Resources)"

  $electron = Get-ElectronVersion $claude
  if (-not $electron) { Die "couldn't tell which Electron version Claude uses (looked at $($claude.Exe))" }
  $arch = if ($claude.Exe -and (Test-Path $claude.Exe)) { Get-PEArch $claude.Exe } else { '' }
  if (-not $arch) { $arch = if ($claude.Resources -match '_arm64_') { 'arm64' } else { 'x64' } }
  Info "Claude runs on Electron $electron ($arch)"

  $appSource = Get-AppSource
  $appVersion = try { (Get-Content (Join-Path $appSource 'package.json') -Raw | ConvertFrom-Json).version } catch { '0.0.0' }
  Info "Claudia $appVersion from $appSource"

  $zip = Get-ElectronZip $electron $arch

  Step 'Putting Claudia together'
  $parent = Split-Path $Target
  New-Item -ItemType Directory -Force $parent | Out-Null
  $stage = Join-Path $parent ('Claudia-stage-' + [Guid]::NewGuid().ToString('N'))
  try {
    Expand-Archive $zip -DestinationPath $stage -Force
    $electronExe = Join-Path $stage 'electron.exe'
    if (-not (Test-Path $electronExe)) { Die 'the Electron zip has no electron.exe' }
    New-ClaudiaExe $electronExe $appSource
    Remove-Item (Join-Path $stage 'resources\default_app.asar') -Force -EA SilentlyContinue
    Copy-Item $appSource (Join-Path $stage 'resources\app') -Recurse -Force
    if ($ScriptPath -and (Test-Path $ScriptPath)) { Copy-Item $ScriptPath (Join-Path $stage 'install.ps1') -Force }
    $license = if ($ScriptDir) { Join-Path $ScriptDir 'LICENSE' } else { '' }
    if ($license -and (Test-Path $license)) { Copy-Item $license (Join-Path $stage 'LICENSE.claudia.txt') -Force }
    elseif (Test-Path (Join-Path $Target 'LICENSE.claudia.txt')) { Copy-Item (Join-Path $Target 'LICENSE.claudia.txt') $stage -Force }
    # Shortcuts and the claude:// handler show this. (A new name: Windows caches icons by
    # path, and older Claudias kept a 16-color copy of Claude's icon as claudia.ico.)
    $iconSource = Join-Path $appSource 'assets\brand\icons\claudia-dark.ico'
    if (Test-Path $iconSource) { Copy-Item $iconSource (Join-Path $stage 'icon.ico') -Force }
    @{ claudia = $appVersion; electron = $electron; arch = $arch; claude = $claude.Version; claudeKind = $claude.Kind; installedAt = (Get-Date).ToString('o') } |
      ConvertTo-Json | Set-Content (Join-Path $stage 'claudia-install.json') -Encoding UTF8
  } catch {
    Remove-Item $stage -Recurse -Force -EA SilentlyContinue
    throw
  }

  $backup = $null
  try {
    Assert-InstallTarget # again: it may have changed during the download
    Stop-Claudia
    if (Test-Path -LiteralPath $Target) {
      $backup = "$Target.previous-" + [Guid]::NewGuid().ToString('N')
      Move-Item -LiteralPath $Target $backup
    }
    Move-Item -LiteralPath $stage $Target
  } catch {
    $why = $_.Exception.Message
    if ($backup -and (Test-Path -LiteralPath $backup) -and -not (Test-Path -LiteralPath $Target)) { Move-Item -LiteralPath $backup $Target -EA SilentlyContinue }
    Remove-Item -LiteralPath $stage -Recurse -Force -EA SilentlyContinue
    if ($_.Exception.Data['ClaudiaDie']) { throw }
    Die "couldn't replace $Target (is Claudia still running?): $why"
  }
  if ($backup) {
    # Claudia's downloaded updates (versions\) survive a Repair. A fresh install from a
    # Claudia folder runs exactly that folder's copy, so it starts without them.
    $oldVersions = Join-Path $backup 'versions'
    if ($Repair -and (Test-Path $oldVersions)) {
      try { Move-Item $oldVersions (Join-Path $Target 'versions') -Force; Info 'kept the downloaded Claudia updates' }
      catch { Warn "couldn't keep the downloaded updates; Claudia downloads them again ($($_.Exception.Message))" }
    }
    Remove-Item $backup -Recurse -Force -EA SilentlyContinue
  }
  Info "installed to $Target"

  $exe = Join-Path $Target 'Claudia.exe'
  $icon = Join-Path $Target 'icon.ico'
  if (-not (Test-Path $icon)) { $icon = '' }

  # Explorer caches an exe's display name ("Electron" from older installs); make it read "Claudia".
  Clear-NameCache $exe

  if ($Repair) {
    Info 'kept your claude:// link choice'
  } elseif ($NoLinks) {
    Step 'Leaving claude:// links with the official Claude'
    Set-LinkSetting $false
  } else {
    Step 'Making Claudia open claude:// links'
    Register-Links $exe $icon
    Set-LinkSetting $true
  }
  if (-not $Repair) {
    $cur = try { (Get-ItemProperty 'HKCU:\Software\Classes\claude\shell\open\command' -EA Stop).'(default)' } catch { '' }
    if ($cur -match '(?i)claudia\.exe') { Register-Links $exe $icon } # keep the path current
  }

  Step 'Creating shortcuts'
  foreach ($lnk in $MainShortcuts) { New-Shortcut $lnk $exe '' $icon 'Claude with themes and plugins' $AppUserModelId }
  $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  New-Shortcut $RepairShortcut $ps "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $Target 'install.ps1')`" -Repair -Target `"$Target`"" $icon 'Fetch the Electron that matches Claude after a Claude update' ''
  Register-Uninstaller $exe $icon $appVersion

  if ($Background) {
    Step 'Telling you Claudia is ready'
    $which = if ($claude.Version) { "Claude $($claude.Version)" } else { 'the updated Claude' }
    Write-RepairResult $true "Claudia runs on $which again (Electron $electron)."
    Start-ClaudiaReady $exe
  } elseif (-not $NoLaunch) {
    Step 'Starting Claudia'
    $prev = $env:ELECTRON_NO_ATTACH_CONSOLE
    $env:ELECTRON_NO_ATTACH_CONSOLE = '1'
    Start-Process $exe
    $env:ELECTRON_NO_ATTACH_CONSOLE = $prev
  }

  Write-Host ''
  Write-Host 'Done. ' -ForegroundColor Green -NoNewline
  Write-Host "Claudia $appVersion is installed (Claude $($claude.Version), Electron $electron)."
  Write-Host '- Claudia keeps its own login: sign in to Claude once in Claudia.'
  Write-Host '- Settings: Claudia menu (Alt shows the menu bar) -> Claudia Settings, or Ctrl+Shift+, in the window.'
  Write-Host "- After a Claude update, if Claudia opens plain Claude instead: Start menu -> 'Repair Claudia'."
  Write-Host "- Uninstall: Windows Settings -> Apps -> Claudia, or: powershell -ExecutionPolicy Bypass -File `"$(Join-Path $Target 'install.ps1')`" -Uninstall -Target `"$Target`""
}

function Invoke-RestoreHandler {
  Step 'Giving claude:// links back to the official Claude'
  Unregister-Links
  if (Restore-OfficialLinks) { Info 'claude:// now opens the official Claude.' }
  else { Info "claude:// is no longer Claudia's. Start the official Claude once so it registers itself again." }
  Set-LinkSetting $false
}

function Invoke-Uninstall {
  Step 'Uninstalling Claudia'
  $removeFolder = Test-ClaudiaFolder $Target
  if (-not $removeFolder -and (Test-Path -LiteralPath $Target)) {
    Die "$Target isn't a Claudia folder (no Claudia.exe and claudia-install.json in it), so it's left alone. Pass the folder Claudia is installed in with -Target."
  }
  Stop-Claudia
  Unregister-Links
  Restore-OfficialLinks | Out-Null
  $MainShortcuts + @($RepairShortcut) | ForEach-Object { Remove-Item $_ -Force -EA SilentlyContinue }
  Remove-Item $UninstallKey -Recurse -Force -EA SilentlyContinue
  Clear-NameCache (Join-Path $Target 'Claudia.exe')
  if ($removeFolder) { Remove-Item -LiteralPath $Target -Recurse -Force -EA SilentlyContinue }
  Info "removed $Target, the shortcuts and the claude:// link"
  if ($Purge) {
    Remove-Item $DataDir, $CacheDir -Recurse -Force -EA SilentlyContinue
    Info "removed your Claudia data (${DataDir}: settings, Claudia's Claude login, logs) and the download cache"
  } else {
    Info "kept your settings and Claudia's Claude login in $DataDir (run with -Uninstall -Purge to remove them)"
  }
  Info 'The official Claude app and its data were not touched.'
  Write-Host ''
  Write-Host 'Claudia uninstalled.' -ForegroundColor Green
}

# Dot-sourcing (". .\install.ps1") only loads the functions, for testing.
if ($MyInvocation.InvocationName -eq '.') { return }

try {
  & {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    if ($env:OS -ne 'Windows_NT' -and -not $env:CLAUDIA_INSTALL_TEST) { Die 'install.ps1 is for Windows.' }
    if ($Uninstall) { Invoke-Uninstall }
    elseif ($RestoreHandler) { Invoke-RestoreHandler }
    else { Install-Claudia }
  }
} catch {
  Write-Host ''
  Write-Host 'error: ' -ForegroundColor Red -NoNewline
  Write-Host $_.Exception.Message
  if (-not $_.Exception.Data['ClaudiaDie']) { Write-Host $_.ScriptStackTrace -ForegroundColor DarkGray }
  if ($Background) {
    Write-RepairResult $false $_.Exception.Message
    Start-ClaudiaReady (Join-Path $Target 'Claudia.exe')
  }
  # Exit code 3 tells install.cmd that the error was shown and waited for; on any other
  # failure it keeps the window open itself.
  if (Test-OwnWindow) { try { Read-Host 'Press Enter to close' | Out-Null; if ($ScriptPath) { exit 3 } } catch {} }
  if ($ScriptPath) { exit 1 }
}
# Double-clicked (install.cmd / uninstall.cmd / the Repair shortcut): keep the window up when
# nothing else opens, so the result can be read.
if (($Repair -or $Uninstall -or $RestoreHandler -or $NoLaunch) -and (Test-OwnWindow)) { try { Read-Host 'Press Enter to close' | Out-Null } catch {} }
