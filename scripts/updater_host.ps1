# Home Desk — Native Messaging Auto-Updater Host (v1.0.0)
# Запускается браузером только по нажатию кнопки "Обновить" в настройках Home Desk.
# Не работает в фоне, не требует прав администратора, качает релизы только с GitHub.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Send-NativeMessage {
    param([hashtable]$Payload)
    $json = $Payload | ConvertTo-Json -Compress -Depth 6
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $lenBytes = [BitConverter]::GetBytes([uint32]$bytes.Length)
    $stdout = [Console]::OpenStandardOutput()
    $stdout.Write($lenBytes, 0, 4)
    $stdout.Write($bytes, 0, $bytes.Length)
    $stdout.Flush()
}

function Read-NativeMessage {
    $stdin = [Console]::OpenStandardInput()
    $lenBuf = New-Object byte[] 4
    $readTotal = 0
    while ($readTotal -lt 4) {
        $n = $stdin.Read($lenBuf, $readTotal, 4 - $readTotal)
        if ($n -le 0) { return $null }
        $readTotal += $n
    }
    $msgLen = [BitConverter]::ToUInt32($lenBuf, 0)
    if ($msgLen -eq 0 -or $msgLen -gt 2097152) { return $null }

    $msgBuf = New-Object byte[] $msgLen
    $readTotal = 0
    while ($readTotal -lt $msgLen) {
        $n = $stdin.Read($msgBuf, $readTotal, [int]$msgLen - $readTotal)
        if ($n -le 0) { break }
        $readTotal += $n
    }
    $text = [System.Text.Encoding]::UTF8.GetString($msgBuf, 0, $readTotal)
    return ($text | ConvertFrom-Json)
}

try {
    $installDir = $PSScriptRoot
    $msg = Read-NativeMessage
    if ($null -eq $msg) {
        exit 0
    }

    $action = ([string]$msg.action).Trim().ToLowerInvariant()

    if ($action -eq 'ping') {
        $curVer = ''
        $manifestFile = Join-Path $installDir 'manifest.json'
        if (Test-Path $manifestFile) {
            try {
                $curVer = (Get-Content $manifestFile -Raw -Encoding UTF8 | ConvertFrom-Json).version
            } catch {}
        }
        Send-NativeMessage @{
            ok = $true
            hostVersion = '1.0.0'
            installDir = $installDir
            installedVersion = [string]$curVer
        }
        exit 0
    }

    if ($action -eq 'update') {
        $repo = ([string]$msg.repo).Trim()
        $downloadUrl = ([string]$msg.downloadUrl).Trim()
        $tagName = ([string]$msg.tagName).Trim()

        $headers = @{
            'User-Agent' = 'HomeDesk-NativeUpdater/1.0'
            'Accept'     = 'application/vnd.github+json'
        }

        if (-not $downloadUrl) {
            if ($repo -notmatch '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$') {
                throw 'Некорректный формат GitHub-репозитория.'
            }
            $rel = Invoke-RestMethod -Uri ("https://api.github.com/repos/$repo/releases/latest") -Headers $headers
            $tagName = [string]$rel.tag_name
            $asset = $rel.assets | Where-Object { $_.name -match '\.zip$' } | Select-Object -First 1
            if ($asset -and $asset.browser_download_url) {
                $downloadUrl = [string]$asset.browser_download_url
            } elseif ($rel.zipball_url) {
                $downloadUrl = [string]$rel.zipball_url
            } else {
                throw 'В последнем релизе не найден .zip архив.'
            }
        }

        if ($downloadUrl -notmatch '^https://(github\.com|api\.github\.com|objects\.githubusercontent\.com|codeload\.github\.com)/') {
            throw 'Загрузка разрешена только с официальных доменов GitHub.'
        }

        $guid = [guid]::NewGuid().ToString('N')
        $tmpZip = Join-Path $env:TEMP ("homedesk_upd_$guid.zip")
        $tmpDir = Join-Path $env:TEMP ("homedesk_ext_$guid")

        try {
            Invoke-WebRequest -Uri $downloadUrl -OutFile $tmpZip -Headers $headers -UseBasicParsing | Out-Null
            Expand-Archive -Path $tmpZip -DestinationPath $tmpDir -Force | Out-Null

            $srcRoot = $tmpDir
            if (-not (Test-Path (Join-Path $srcRoot 'manifest.json'))) {
                $found = Get-ChildItem -Path $tmpDir -Filter 'manifest.json' -Recurse -File | Select-Object -First 1
                if ($found) {
                    $srcRoot = $found.DirectoryName
                } else {
                    throw 'В скачанном архиве не найден manifest.json.'
                }
            }

            $items = Get-ChildItem -Path $srcRoot -Recurse -Force
            foreach ($item in $items) {
                $relPath = $item.FullName.Substring($srcRoot.Length).TrimStart('\', '/')
                if (-not $relPath) { continue }
                if ($relPath -ieq 'com.homedesk.updater.json') { continue }

                $destPath = Join-Path $installDir $relPath
                if ($item.PSIsContainer) {
                    if (-not (Test-Path $destPath)) {
                        New-Item -ItemType Directory -Path $destPath -Force | Out-Null
                    }
                } else {
                    $parent = Split-Path -Path $destPath -Parent
                    if ($parent -and -not (Test-Path $parent)) {
                        New-Item -ItemType Directory -Path $parent -Force | Out-Null
                    }
                    try {
                        Copy-Item -Path $item.FullName -Destination $destPath -Force
                    } catch {
                        if ($relPath -ine 'updater_host.bat') {
                            throw
                        }
                    }
                }
            }

            $newVer = ''
            $manifestFile = Join-Path $installDir 'manifest.json'
            if (Test-Path $manifestFile) {
                $newVer = [string](Get-Content $manifestFile -Raw -Encoding UTF8 | ConvertFrom-Json).version
            }

            Send-NativeMessage @{
                ok = $true
                version = $newVer
                tagName = $tagName
                installDir = $installDir
            }
        } finally {
            Remove-Item -Path $tmpZip -Force -ErrorAction SilentlyContinue
            Remove-Item -Path $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
        }
        exit 0
    }

    Send-NativeMessage @{
        ok = $false
        error = "Неизвестная команда: $action"
    }
} catch {
    Send-NativeMessage @{
        ok = $false
        error = $_.Exception.Message
    }
}
