@echo off
rem Double-click to remove Claudia. Your settings and login stay unless you add -Purge.
setlocal
if not exist "%~dp0install.ps1" goto :nozip
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Uninstall %*
set "CLAUDIA_EXIT=%errorlevel%"
rem install.ps1 exits with 3 after showing its own error and waiting. Any other failure
rem means PowerShell could not run it at all, so keep the window open to show why.
if "%CLAUDIA_EXIT%"=="0" exit /b 0
if "%CLAUDIA_EXIT%"=="3" exit /b 3
echo.
echo PowerShell could not run install.ps1 (exit code %CLAUDIA_EXIT%). The lines above say why.
echo.
pause
exit /b %CLAUDIA_EXIT%

:nozip
echo.
echo install.ps1 is not next to this file. Windows is probably running it from inside
echo the zip. Right-click the zip, choose Extract All, then run it from the extracted folder.
echo.
pause
exit /b 1
