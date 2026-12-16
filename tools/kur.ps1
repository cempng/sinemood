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
    $sc.Description = 'Sinemood - Stremio'
    $exe = Join-Path $root 'Sinemood.exe'
    if (Test-Path $exe) { $sc.IconLocation = "$exe,0" }
    $sc.Save()
}

# 0) Önceki kurulumu (eski adı "Izleme Rehberi" olanlar dahil) kapat ve kısayollarını sil;
#    yoksa eski izleyici açık kalır ve yenisi başlamaz.
foreach ($dir in @([Environment]::GetFolderPath('Startup'), [Environment]::GetFolderPath('Programs'))) {
    foreach ($name in @('Izleme Rehberi.lnk', 'Sinemood.lnk')) {
        $lnk = Join-Path $dir $name
        if (Test-Path $lnk) { Remove-Item $lnk -Force }
    }
}
$all = Get-CimInstance Win32_Process
foreach ($t in ($all | Where-Object { $_.Name -eq 'powershell.exe' -and $_.CommandLine -like '*tray.ps1*' })) {
    foreach ($child in ($all | Where-Object { $_.ParentProcessId -eq $t.ProcessId })) {
        try { Stop-Process -Id $child.ProcessId -Force -ErrorAction Stop } catch {}
    }
    try { Stop-Process -Id $t.ProcessId -Force -ErrorAction Stop } catch {}
}
foreach ($p in ($all | Where-Object { $_.Name -in @('IzlemeRehberi.exe', 'Sinemood.exe') })) {
    try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop } catch {}
}
$old = Join-Path $root 'IzlemeRehberi.exe'
if (Test-Path $old) { Start-Sleep -Milliseconds 500; Remove-Item $old -Force -ErrorAction SilentlyContinue }

# 1) Windows açılışında hafif izleyiciyi başlat (eklentiyi yalnızca Stremio açıkken çalıştırır)
New-Shortcut (Join-Path ([Environment]::GetFolderPath('Startup')) 'Sinemood.lnk') ('"' + $vbs + '"')

# 2) Başlat menüsü: ayar sayfasını açar
New-Shortcut (Join-Path ([Environment]::GetFolderPath('Programs')) 'Sinemood.lnk') ('"' + $vbs + '" open')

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
