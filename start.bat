@echo off
setlocal EnableDelayedExpansion
chcp 65001 > nul
title Задание на выполнение инженерных изысканий (XML Минстрой РФ)

echo =====================================================================
echo  Запуск веб-приложения для формирования ТЗ на инженерные изыскания
echo =====================================================================
echo.

cd /d "%~dp0"

set "PY_CMD="
where python >nul 2>nul
if not errorlevel 1 (
    set "PY_CMD=python"
) else (
    where py >nul 2>nul
    if not errorlevel 1 set "PY_CMD=py -3"
)

if "%PY_CMD%"=="" (
    echo [НЕТ] Python 3 не найден в системе.
    set /p "ANS_PY=Установить Python 3 автоматически через winget? [Y/N]: "
    if /I "!ANS_PY!"=="Y" goto install_python
    if /I "!ANS_PY!"=="Д" goto install_python
    if /I "!ANS_PY!"=="y" goto install_python
    if /I "!ANS_PY!"=="д" goto install_python
    echo Без Python сервер запустить нельзя. Можно открыть index.html напрямую в браузере.
    pause
    exit /b 1
)

echo [OK]  Найден Python: %PY_CMD%

where curl.exe >nul 2>nul
if errorlevel 1 (
    echo [!]   curl.exe не найден - запросы к ЕГРЮЛ пойдут через urllib.
) else (
    echo [OK]  curl.exe доступен.
)

echo.
echo Проверка необходимых библиотек Python...
set "MISSING_PKGS="
for /f "usebackq delims=" %%m in (`%PY_CMD% -c "import importlib.util; req=['flask','xmlschema','lxml','pypdf']; miss=[p for p in req if importlib.util.find_spec(p) is None]; print(' '.join(miss) if miss else 'NONE')"`) do (
    set "MISSING_PKGS=%%m"
)

if "%MISSING_PKGS%"=="" set "MISSING_PKGS=NONE"
if /I "%MISSING_PKGS%"=="NONE" (
    echo [OK]  Все библиотеки из requirements.txt установлены.
    goto start_server
)

echo [НЕТ] Не установлены библиотеки: %MISSING_PKGS%
echo       Без них работает базовый сервер, но без серверной XSD-валидации и PDF.
set /p "ANS_PIP=Установить недостающие библиотеки? [Y/N]: "
if /I "!ANS_PIP!"=="Y" goto install_pkgs
if /I "!ANS_PIP!"=="Д" goto install_pkgs
if /I "!ANS_PIP!"=="y" goto install_pkgs
if /I "!ANS_PIP!"=="д" goto install_pkgs
echo Пропуск установки. Запуск на встроенном сервере...
goto start_server

:install_pkgs
echo Установка библиотек из requirements.txt ...
%PY_CMD% -m pip install -r requirements.txt
if errorlevel 1 (
    echo [!] Ошибка установки библиотек. Пробую запустить на встроенном сервере...
) else (
    echo [OK] Библиотеки успешно установлены.
)

:start_server
echo.
echo Запуск веб-сервера через %PY_CMD% ...
set "TZ_OPEN_BROWSER=1"
if "%1"=="--check-only" exit /b 0
%PY_CMD% app.py
pause
exit /b 0

:install_python
where winget >nul 2>nul
if errorlevel 1 (
    echo [!] winget не найден. Открою страницу загрузки Python 3...
    start "" https://www.python.org/downloads/
    pause
    exit /b 1
)
echo Установка Python 3.12 через winget...
winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements
echo После установки перезапустите start.bat, чтобы обновился PATH.
pause
exit /b 0
