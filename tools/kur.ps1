$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$vbs = Join-Path $PSScriptRoot 'baslat-gizli.vbs'
$wscript = Join-Path $env:WINDIR 'System32\wscript.exe'
$ws = New-Object -ComObject WScript.Shell

function New-Shortcut($path, $arguments) {
    $sc = $ws.CreateShortcut($path)
    $sc.TargetPath = $wscript
    $sc.Arguments = $arguments
    $sc.WorkingDirectory = $root
    $sc.Description = 'Izleme Rehberi - Stremio'
    $exe = Join-Path $root 'IzlemeRehberi.exe'
    if (Test-Path $exe) { $sc.IconLocation = "$exe,0" }
    $sc.Save()
}

# 1) Windows açılışında hafif izleyiciyi başlat (eklentiyi yalnızca Stremio açıkken çalıştırır)
New-Shortcut (Join-Path ([Environment]::GetFolderPath('Startup')) 'Izleme Rehberi.lnk') ('"' + $vbs + '"')

# 2) Başlat menüsü: ayar sayfasını açar
New-Shortcut (Join-Path ([Environment]::GetFolderPath('Programs')) 'Izleme Rehberi.lnk') ('"' + $vbs + '" open')

# 3) Şimdi başlat; izleyici eklenti hazır olunca ayar sayfasını kendisi açar
Start-Process $wscript -ArgumentList ('"' + $vbs + '"', 'open')

$ok = $false
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    try { Invoke-RestMethod -Uri 'http://127.0.0.1:7000/api/ping' -TimeoutSec 2 | Out-Null; $ok = $true; break } catch {}
}
if ($ok) { exit 0 }
Write-Host ''
Write-Host ' Eklenti baslatilamadi. data\sunucu.log dosyasina bak.'
Write-Host ' The addon could not start. Check data\sunucu.log.'
exit 1
