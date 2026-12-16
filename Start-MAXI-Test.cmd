@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24 LTS or newer from https://nodejs.org/en/download and reopen this file.
 pause
 exit /b 1
)
node.exe -e "process.exit(parseInt(process.versions.node) >= 24 ? 0 : 1)"
if errorlevel 1 (
 echo Please update Node.js to version 24 LTS or newer first.
 pause
 exit /b 1
)
node.exe --disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tests/maxi-plus/start.mjs
if errorlevel 1 pause
