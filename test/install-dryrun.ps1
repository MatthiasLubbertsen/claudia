# Dry run of install.ps1 on any OS with pwsh: real download, checksum, staging and swap;
# registry, shortcuts and the icon are stubbed. Set LOCALAPPDATA, APPDATA, USERPROFILE and
# SystemRoot to scratch folders and CLAUDIA_CLAUDE_RESOURCES to an extracted Claude first.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..' 'install.ps1')
$script:ClaudeResources = $env:CLAUDIA_CLAUDE_RESOURCES
$script:Target = Join-Path $env:LOCALAPPDATA 'Claudia'
$script:NoLaunch = $true
function Register-Links { param($exe, $icon) Info "(stub) Register-Links $exe" }
function New-Shortcut { param($lnk) Info "(stub) shortcut $lnk" }
function Register-Uninstaller { Info '(stub) uninstaller' }
function Remove-ItemProperty { }
function Save-ClaudeIcon { Info '(stub) icon' }
function Add-FakeUpdate { New-Item -ItemType Directory -Force (Join-Path $script:Target 'versions/0123456789ab/app') | Out-Null; 'x' | Set-Content (Join-Path $script:Target 'versions/0123456789ab/app/main.js') }
$fakeUpdate = Join-Path $script:Target 'versions/0123456789ab/app/main.js'
Install-Claudia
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
