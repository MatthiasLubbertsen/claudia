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
Install-Claudia
'--- second run (update over an existing install) ---'
Install-Claudia
'--- repair from the installed copy ---'
$script:ScriptDir = $script:Target
$script:Repair = $true
Install-Claudia
