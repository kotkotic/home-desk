@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title Home Desk — Удаление автообновления и файлов

set "HOST_NAME=com.homedesk.updater"
set "TARGET_DIR=%LOCALAPPDATA%\HomeDesk"

echo.
echo ============================================================
echo   Home Desk — Полное удаление
echo ============================================================
echo.
echo Это удалит:
echo   - записи автообновления из реестра ^(HKCU^)
echo   - папку %TARGET_DIR%
echo.
set /p "CONFIRM=Продолжить? (y/N): "
if /I not "%CONFIRM%"=="y" if /I not "%CONFIRM%"=="д" if /I not "%CONFIRM%"=="yes" (
  echo Отменено.
  pause
  exit /b 0
)

echo.
echo [1/2] Удаление записей из реестра HKCU...
reg delete "HKCU\Software\Google\Chrome\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1
reg delete "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1
reg delete "HKCU\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1
reg delete "HKCU\Software\Vivaldi\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1
reg delete "HKCU\Software\Yandex\YandexBrowser\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1
reg delete "HKCU\Software\Opera Software\Opera Stable\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1

echo [2/2] Удаление папки %TARGET_DIR%...
set "CUR_DIR=%~dp0"
if "!CUR_DIR:~-1!"=="\" set "CUR_DIR=!CUR_DIR:~0,-1!"

echo.
echo ============================================================
echo   Готово! Автообновление и файлы Home Desk удалены.
echo   Осталось нажать "Удалить" на карточке расширения в chrome://extensions.
echo ============================================================
echo.

if /I "!CUR_DIR!"=="%TARGET_DIR%" (
  echo Окно закроется, и папка будет удалена через секунду...
  start "" /b cmd /c "timeout /t 2 /nobreak >nul & rmdir /s /q "%TARGET_DIR%""
  exit /b 0
) else (
  if exist "%TARGET_DIR%" rmdir /s /q "%TARGET_DIR%" >nul 2>&1
  pause
  exit /b 0
)
