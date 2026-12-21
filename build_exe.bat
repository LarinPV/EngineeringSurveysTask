@echo off
chcp 65001 > nul
title Сборщик EngineeringSurveysTask-01-00.exe
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build_exe.ps1"
pause
