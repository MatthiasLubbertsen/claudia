# Dry run of install.ps1 on any OS with pwsh: real download, checksum, staging, branding
# and swap; registry and shortcuts are stubbed. Set LOCALAPPDATA, APPDATA, USERPROFILE and
# SystemRoot to scratch folders and CLAUDIA_CLAUDE_RESOURCES to an extracted Claude first.
# Needs node on PATH (it stands in for Electron's Node to run app/brand.js).
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..' 'install.ps1')
$script:ClaudeResources = $env:CLAUDIA_CLAUDE_RESOURCES
$script:Target = Join-Path $env:LOCALAPPDATA 'Claudia'
$script:NoLaunch = $true
function Register-Links { param($exe, $icon) Info "(stub) Register-Links $exe" }
function New-Shortcut { param($lnk) Info "(stub) shortcut $lnk" }
function Register-Uninstaller { Info '(stub) uninstaller' }
function Remove-ItemProperty { }
# electron.exe can't run here, so the system's node runs app/brand.js on it instead. The
# "does the renamed exe start" check can't run either; it answers like Electron would.
function Invoke-AsNode {
  param($exe, $arguments)
  if ($arguments[0] -eq '-e') { return [pscustomobject]@{ Code = 0; Out = '45.6.1'; Err = '' } }
  $out = & node @arguments 2>&1
  [pscustomobject]@{ Code = $LASTEXITCODE; Out = ($out -join "`n"); Err = '' }
}
function Read-Exe { param($exe) node (Join-Path $PSScriptRoot '..' 'app' 'brand.js') --read $exe | ConvertFrom-Json }
function Add-FakeUpdate { New-Item -ItemType Directory -Force (Join-Path $script:Target 'versions/0123456789ab/app') | Out-Null; 'x' | Set-Content (Join-Path $script:Target 'versions/0123456789ab/app/main.js') }
$fakeUpdate = Join-Path $script:Target 'versions/0123456789ab/app/main.js'
Install-Claudia
$info = Read-Exe (Join-Path $script:Target 'Claudia.exe')
if ($info.description -ne 'Claudia' -or $info.iconSizes.Count -ne 8) { throw "Claudia.exe isn't branded: $($info | ConvertTo-Json -Compress)" }
'ok: Claudia.exe calls itself Claudia, icon ' + ($info.iconSizes -join '/')
if (Test-Path (Join-Path $script:Target 'electron.exe')) { throw 'electron.exe was left behind' } else { 'ok: no electron.exe left' }
if (Test-Path (Join-Path $script:Target 'icon.ico')) { 'ok: icon.ico installed' } else { throw 'icon.ico is missing' }
Add-FakeUpdate
'--- second run (update over an existing install) ---'
Install-Claudia
if (Test-Path $fakeUpdate) { throw 'a fresh install should not keep downloaded updates' } else { 'ok: fresh install starts without downloaded updates' }
Add-FakeUpdate
'--- repair from the installed copy ---'
$script:ScriptDir = $script:Target
$script:Repair = $true
Install-Claudia
if (Test-Path $fakeUpdate) { 'ok: repair kept the downloaded updates' } else { throw 'repair lost the downloaded updates' }

'--- background repair (what Claudia starts after a Claude update) ---'
function Start-ClaudiaReady { param($exe) Info "(stub) start $exe --claudia-ready" }
'{"at": 1}' | Set-Content (Join-Path $env:APPDATA 'Claudia/repair-running.json')
$script:Background = $true
Install-Claudia
$result = Get-Content (Join-Path $env:APPDATA 'Claudia/repair-result.json') -Raw | ConvertFrom-Json
if ($result.ok -ne $true) { throw 'background repair did not report success' } else { "ok: background repair wrote: $($result.message)" }
if (Test-Path (Join-Path $env:APPDATA 'Claudia/repair-running.json')) { throw 'repair-running.json should be gone' } else { 'ok: repair lock removed' }
if (Test-Path $fakeUpdate) { 'ok: background repair kept the downloaded updates' } else { throw 'background repair lost the downloaded updates' }

'--- branding fails: Claudia.exe is plain Electron, the install goes on ---'
$script:Background = $false
function Invoke-AsNode { param($exe, $arguments) [pscustomobject]@{ Code = 1; Out = ''; Err = 'simulated failure' } }
Install-Claudia
$info = Read-Exe (Join-Path $script:Target 'Claudia.exe')
if ($info.description -ne 'Electron') { throw "expected a plain Electron exe, got $($info.description)" } else { 'ok: unbranded fallback installed' }
