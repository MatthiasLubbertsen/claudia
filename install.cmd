@echo off
rem Double-click to install or update Claudia. Pass options through, e.g. install.cmd -NoLinks
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
