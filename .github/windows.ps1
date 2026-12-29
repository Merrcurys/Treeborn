$ErrorActionPreference = 'Stop'
$root = Join-Path $PWD "src-tauri/target/$env:TARGET/release"
$installer = @(Get-ChildItem "$root/bundle/nsis/*.exe")
if ($installer.Count -ne 1) { throw "Ожидался один установщик NSIS" }
$env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:RUNNER_TEMP 'treeborn-review'
function Test-TreebornWindow([string]$Path) {
    $app = Start-Process -FilePath $Path -PassThru -WindowStyle Hidden
    try {
        $limit = (Get-Date).AddSeconds(45)
        while (!$app.HasExited -and $app.MainWindowHandle -eq [IntPtr]::Zero -and (Get-Date) -lt $limit) {
            Start-Sleep -Milliseconds 500
            $app.Refresh()
        }
        if ($app.HasExited -or $app.MainWindowHandle -eq [IntPtr]::Zero -or !$app.Responding) {
            throw "Treeborn не открыл окно"
        }
    } finally {
        if (!$app.HasExited) {
            if (!$app.CloseMainWindow() -or !$app.WaitForExit(10000)) {
                $app.Kill()
                $app.WaitForExit()
            }
        }
        $app.Dispose()
    }
}
function Invoke-TreebornSetup([string]$Path, [string]$Arguments) {
    $process = Start-Process -FilePath $Path -ArgumentList $Arguments -PassThru -WindowStyle Hidden -Wait
    try {
        if ($process.ExitCode -ne 0) { throw "Ошибка NSIS $($process.ExitCode) при запуске $Path" }
    } finally {
        $process.Dispose()
    }
}

function Wait-TreebornFile([string]$Path, [switch]$Removed) {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        if ($Removed) {
            if (!(Test-Path -LiteralPath $Path -ErrorAction Stop)) { return }
        } else {
            # После выхода процесса Windows ещё может удерживать образ EXE.
            # Проверяем доступ без изменения содержимого и закрываем дескриптор до NSIS.
            try {
                [IO.File]::Open($Path, 'Open', 'ReadWrite', 'None').Dispose()
                return
            } catch [IO.IOException], [UnauthorizedAccessException] {
                $reason = $_.Exception.Message
            }
        }
        Start-Sleep -Milliseconds 250
    } while ($timer.Elapsed.TotalSeconds -lt 30)

    Get-Process -Name treeborn,uninstall -ErrorAction SilentlyContinue |
        Format-Table Id,ProcessName,Path | Out-Host
    if ($Removed) { throw "NSIS завершился успешно, но через 30 секунд остался файл $Path" }
    throw "Не удалось получить исключительный доступ к $Path за 30 секунд. $reason"
}

Test-TreebornWindow "$root/treeborn.exe"
$destination = Join-Path $env:RUNNER_TEMP 'TreebornInstall'
Invoke-TreebornSetup $installer[0].FullName "/S /D=$destination"
Test-TreebornWindow "$destination/treeborn.exe"
Wait-TreebornFile "$destination/treeborn.exe"
Invoke-TreebornSetup "$destination/uninstall.exe" "/S _?=$destination"
Wait-TreebornFile "$destination/treeborn.exe" -Removed

New-Item -ItemType Directory -Path packages,portable | Out-Null
Copy-Item $installer[0].FullName "packages/Treeborn-$env:PLATFORM-setup.exe"
$zip = "portable/Treeborn-$env:PLATFORM-Portable.zip"
Compress-Archive -LiteralPath "$root/treeborn.exe" -DestinationPath $zip
Expand-Archive -LiteralPath $zip -DestinationPath "$env:RUNNER_TEMP/portable"
if ((Get-FileHash "$root/treeborn.exe").Hash -ne (Get-FileHash "$env:RUNNER_TEMP/portable/treeborn.exe").Hash) {
    throw "Содержимое архива отличается от сборки"
}
