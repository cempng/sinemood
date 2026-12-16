$root = Split-Path $PSScriptRoot -Parent

foreach ($dir in @([Environment]::GetFolderPath('Startup'), [Environment]::GetFolderPath('Programs'))) {
    $lnk = Join-Path $dir 'Izleme Rehberi.lnk'
    if (Test-Path $lnk) { Remove-Item $lnk -Force }
}

# Bu klasörün tepsi uygulamasını ve onun başlattığı sunucuyu kapat
$all = Get-CimInstance Win32_Process
$trays = $all | Where-Object { $_.Name -eq 'powershell.exe' -and $_.CommandLine -like '*tray.ps1*' -and $_.CommandLine -like ('*' + $root + '*') }
foreach ($t in $trays) {
    foreach ($child in ($all | Where-Object { $_.ParentProcessId -eq $t.ProcessId })) {
        try { Stop-Process -Id $child.ProcessId -Force -ErrorAction Stop } catch {}
    }
    try { Stop-Process -Id $t.ProcessId -Force -ErrorAction Stop } catch {}
}
$exe = Join-Path $root 'IzlemeRehberi.exe'
foreach ($p in ($all | Where-Object { $_.ExecutablePath -eq $exe })) {
    try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop } catch {}
}

Write-Host ''
Write-Host ' Izleme Rehberi kaldirildi: otomatik baslatma kapatildi ve eklenti durduruldu.'
Write-Host ' Stremio > Eklentiler bolumunden eklentiyi de kaldirabilirsin. Bu klasoru silebilirsin.'
Write-Host ''
Write-Host ' Watch Guide removed: autostart disabled and the addon stopped.'
