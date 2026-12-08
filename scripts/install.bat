@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title Home Desk - Установка и настройка автообновления

set "EXT_ID=jahjkgijneocdldpgmbhmjkehjnnmcni"
set "HOST_NAME=com.homedesk.updater"
set "TARGET_DIR=%LOCALAPPDATA%\HomeDesk"

echo.
echo ============================================================
echo   Home Desk - Установка и автообновление в 1 клик
echo ============================================================
echo.

set "ROOT_DIR=%~dp0"
if "!ROOT_DIR:~-1!"=="\" set "ROOT_DIR=!ROOT_DIR:~0,-1!"

set "EXT_DIR="
if exist "!ROOT_DIR!\extension\manifest.json" (
  set "EXT_DIR=!ROOT_DIR!\extension"
) else if exist "!ROOT_DIR!\manifest.json" (
  set "EXT_DIR=!ROOT_DIR!"
) else if exist "!ROOT_DIR!\app\manifest.json" (
  set "EXT_DIR=!ROOT_DIR!\app"
) else (
  echo [Ошибка] Не найден manifest.json ни в extension\, ни рядом с install.bat.
  echo Сначала распакуй архив Home Desk и запусти install.bat из распакованной папки.
  echo.
  pause
  exit /b 1
)

echo [1/3] Копирование файлов расширения в постоянную папку:
echo       %TARGET_DIR%

if /I not "!EXT_DIR!"=="%TARGET_DIR%" (
  if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"
  xcopy "!EXT_DIR!\*" "%TARGET_DIR%\" /E /I /Y /Q >nul
  if errorlevel 1 (
    echo [Ошибка] Не удалось скопировать файлы расширения в %TARGET_DIR%.
    pause
    exit /b 1
  )
) else (
  echo       Файлы уже находятся в %TARGET_DIR% - пропускаем копирование.
)

for %%F in (updater_host.bat updater_host.ps1 uninstall.bat update.bat) do (
  if exist "!ROOT_DIR!\%%F" (
    if /I not "!ROOT_DIR!"=="%TARGET_DIR%" (
      copy /Y "!ROOT_DIR!\%%F" "%TARGET_DIR%\%%F" >nul
    )
  )
)

echo [2/3] Создание манифеста автообновления и регистрация в браузерах...
echo       ^(Права администратора не требуются - запись только в HKCU^)

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference = 'Stop'; " ^
  "$dir = '%TARGET_DIR%'; " ^
  "$hostPath = Join-Path $dir 'updater_host.bat'; " ^
  "$jsonPath = Join-Path $dir '%HOST_NAME%.json'; " ^
  "$obj = [ordered]@{ " ^
  "  name = '%HOST_NAME%'; " ^
  "  description = 'Home Desk One-Click Auto-Updater'; " ^
  "  path = $hostPath; " ^
  "  type = 'stdio'; " ^
  "  allowed_origins = @('chrome-extension://%EXT_ID%/') " ^
  "}; " ^
  "$json = $obj | ConvertTo-Json -Depth 4; " ^
  "[System.IO.File]::WriteAllText($jsonPath, $json, (New-Object System.Text.UTF8Encoding($false))); " ^
  "$keys = @( " ^
  "  'HKCU:\Software\Google\Chrome\NativeMessagingHosts\%HOST_NAME%', " ^
  "  'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\%HOST_NAME%', " ^
  "  'HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\%HOST_NAME%', " ^
  "  'HKCU:\Software\Vivaldi\NativeMessagingHosts\%HOST_NAME%', " ^
  "  'HKCU:\Software\Yandex\YandexBrowser\NativeMessagingHosts\%HOST_NAME%', " ^
  "  'HKCU:\Software\Opera Software\Opera Stable\NativeMessagingHosts\%HOST_NAME%' " ^
  "); " ^
  "foreach ($k in $keys) { New-Item -Path $k -Force | Out-Null; Set-ItemProperty -Path $k -Name '(Default)' -Value $jsonPath }"

if errorlevel 1 (
  echo [Ошибка] Не удалось зарегистрировать модуль автообновления.
  pause
  exit /b 1
)

echo [3/3] Копирование пути папки в буфер обмена...
<nul set /p="%TARGET_DIR%" | clip

echo.
echo ============================================================
echo   Готово! Остался один шаг в браузере:
echo ============================================================
echo.
echo   Первичная установка:
echo   1. Открой chrome://extensions ^(или edge://extensions^)
echo   2. Включи "Режим разработчика" ^(переключатель справа сверху^)
echo   3. Нажми "Загрузить распакованное" -^> вставь путь ^(Ctrl+V^) -^> Enter
echo.
echo   Обновление поверх старой версии ^(без потери настроек^):
echo   - Открой chrome://extensions и нажми кнопку обновления на карточке Home Desk
echo   - Или в будущем обновляй в 1 клик: Настройки Home Desk -^> Обновления
echo.
echo   Путь уже скопирован в буфер обмена:
echo   %TARGET_DIR%
echo.
echo   После этого скачанный архив можно удалить.
echo   Для полного удаления в любой момент запусти uninstall.bat в той же папке.
echo.
pause
