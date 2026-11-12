@echo off
cd /d "%~dp0"
title WP-NECO PLaMo 3 Translate 8B
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-windows.ps1"
if errorlevel 1 pause
