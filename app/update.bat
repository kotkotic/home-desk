@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

:: =========================================================================
:: Home Desk — Автообновление папки расширения с GitHub Releases
:: Положи этот файл в папку расширения (рядом с manifest.json).
:: Скрипт скачает последний .zip релиз и аккуратно обновит файлы на месте,
:: сохранив путь папки (ID расширения и весь рабочий стол НЕ слетят).
:: =========================================================================

:: Укажи свой репозиторий в формате "username/repo":
set "GITHUB_REPO=kotkotic/home-desk"

if "%GITHUB_REPO%"=="" (
  echo.
  echo [!] В скрипте ещё не указан GitHub-репозиторий.
  set /p "GITHUB_REPO=Введи репозиторий (например, username/home-desk): "
)

if "%GITHUB_REPO%"=="" (
  echo [Ошибка] Репозиторий не указан. Выход.
  pause
  exit /b 1
)

echo.
echo ============================================================
echo   Home Desk — Обновление с GitHub (%GITHUB_REPO%)
echo ============================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference = 'Stop'; " ^
  "$repo = '%GITHUB_REPO%'.Trim(); " ^
  "$dir = (Get-Location).Path; " ^
  "if (-not (Test-Path (Join-Path $dir 'manifest.json'))) { Write-Host '[!] Запусти update.bat из папки расширения (где лежит manifest.json).' -ForegroundColor Yellow; exit 1 }; " ^
  "$localVer = (Get-Content (Join-Path $dir 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version; " ^
  "Write-Host ('Текущая версия: v' + $localVer) -ForegroundColor Cyan; " ^
  "$headers = @{ 'User-Agent' = 'MyCustomNewTab-Updater'; 'Accept' = 'application/vnd.github+json' }; " ^
  "$rel = Invoke-RestMethod -Uri ('https://api.github.com/repos/' + $repo + '/releases/latest') -Headers $headers; " ^
  "$remoteTag = $rel.tag_name; " ^
  "$remoteVer = $remoteTag -replace '^[vV]', ''; " ^
  "Write-Host ('Последний релиз: ' + $remoteTag) -ForegroundColor Green; " ^
  "if ($remoteVer -eq $localVer) { Write-Host 'У тебя уже установлена последняя версия!' -ForegroundColor Green; exit 0 }; " ^
  "$asset = $rel.assets | Where-Object { $_.name -match '\.zip$' } | Select-Object -First 1; " ^
  "$zipUrl = if ($asset) { $asset.browser_download_url } else { $rel.zipball_url }; " ^
  "$tmpZip = Join-Path $env:TEMP ('my_newtab_update_' + [guid]::NewGuid().ToString('N') + '.zip'); " ^
  "$tmpDir = Join-Path $env:TEMP ('my_newtab_extract_' + [guid]::NewGuid().ToString('N')); " ^
  "Write-Host ('Скачивание: ' + $zipUrl); " ^
  "Invoke-WebRequest -Uri $zipUrl -OutFile $tmpZip -Headers $headers; " ^
  "Expand-Archive -Path $tmpZip -DestinationPath $tmpDir -Force; " ^
  "$srcRoot = $tmpDir; " ^
  "if (-not (Test-Path (Join-Path $srcRoot 'manifest.json'))) { " ^
  "  $found = Get-ChildItem -Path $tmpDir -Filter 'manifest.json' -Recurse -File | Select-Object -First 1; " ^
  "  if ($found) { $srcRoot = $found.DirectoryName } else { throw 'В архиве не найден manifest.json' } " ^
  "}; " ^
  "Write-Host 'Копирование новых файлов поверх текущей папки...'; " ^
  "Copy-Item -Path (Join-Path $srcRoot '*') -Destination $dir -Recurse -Force; " ^
  "Remove-Item -Path $tmpZip -Force -ErrorAction SilentlyContinue; " ^
  "Remove-Item -Path $tmpDir -Recurse -Force -ErrorAction SilentlyContinue; " ^
  "Write-Host ''; " ^
  "Write-Host ('Готово! Расширение обновлено до ' + $remoteTag) -ForegroundColor Green; " ^
  "Write-Host 'Теперь открой chrome://extensions и нажми иконку обновления (круговую стрелку).' -ForegroundColor Yellow; " ^
  "Write-Host 'НЕ удаляй расширение — все твои виджеты, темы и обои сохранятся!' -ForegroundColor Cyan;"

echo.
pause
