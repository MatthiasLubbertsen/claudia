@echo off
rem Double-click to remove Claudia. Your settings and login stay unless you add -Purge.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Uninstall %*
