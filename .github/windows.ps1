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
    }
}
function Invoke-TreebornSetup([string]$Path, [string]$Arguments) {
    $process = Start-Process -FilePath $Path -ArgumentList $Arguments -PassThru -WindowStyle Hidden -Wait
    if ($process.ExitCode -ne 0) { throw "Ошибка NSIS $($process.ExitCode)" }
}

Test-TreebornWindow "$root/treeborn.exe"
$destination = Join-Path $env:RUNNER_TEMP 'TreebornInstall'
Invoke-TreebornSetup $installer[0].FullName "/S /D=$destination"
Test-TreebornWindow "$destination/treeborn.exe"
Invoke-TreebornSetup "$destination/uninstall.exe" "/S _?=$destination"
if (Test-Path "$destination/treeborn.exe") { throw "Приложение не удалено" }

New-Item -ItemType Directory -Path packages,portable | Out-Null
Copy-Item $installer[0].FullName "packages/Treeborn-$env:PLATFORM-setup.exe"
$zip = "portable/Treeborn-$env:PLATFORM-Portable.zip"
Compress-Archive -LiteralPath "$root/treeborn.exe" -DestinationPath $zip
Expand-Archive -LiteralPath $zip -DestinationPath "$env:RUNNER_TEMP/portable"
if ((Get-FileHash "$root/treeborn.exe").Hash -ne (Get-FileHash "$env:RUNNER_TEMP/portable/treeborn.exe").Hash) {
    throw "Содержимое архива отличается от сборки"
}
