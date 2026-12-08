@echo off
chcp 65001 > nul
title Сборщик TzMinstroy.exe
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build_exe.ps1"
pause
