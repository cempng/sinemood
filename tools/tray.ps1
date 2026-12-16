param([string]$Root, [switch]$OpenSettings, [string[]]$Watch = @('stremio-shell-ng', 'stremio'), [int]$Grace = 60)

# Sinemood: Stremio açılınca eklentiyi başlatır, Stremio kapanınca durdurur.
# Saatin yanında simge gösterir. Windows açılışında hafif bir izleyici olarak başlar.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

if (-not $Root) { $Root = Split-Path $PSScriptRoot -Parent }
$dataDir = Join-Path $Root 'data'
$flag = Join-Path $dataDir 'open-settings.flag'

# Tek kopya. Zaten çalışıyorsa ve ayarlar istendiyse, çalışan kopyaya haber ver.
$created = $false
# Kilit adı eski sürümlerle aynı kalmalı (eski adı İzleme Rehberi).
$mutex = New-Object System.Threading.Mutex($true, 'Local\IzlemeRehberiTray', [ref]$created)
if (-not $created) {
    if ($OpenSettings) {
        New-Item -ItemType Directory -Force $dataDir | Out-Null
        Set-Content -Path $flag -Value '1'
    }
    exit 0
}

$port = 7000
$envFile = Join-Path $Root '.env'
if (Test-Path $envFile) {
    $m = Select-String -Path $envFile -Pattern '^\s*PORT\s*=\s*(\d+)' | Select-Object -First 1
    if ($m) { $port = [int]$m.Matches[0].Groups[1].Value }
}
$base = "http://127.0.0.1:$port"
$settingsUrl = "$base/configure"

$tr = $true
try {
    $s = Get-Content (Join-Path $dataDir 'settings.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($s.lang -and -not $s.lang.StartsWith('tr')) { $tr = $false }
} catch {}
function Tx($a, $b) { if ($tr) { $a } else { $b } }

$exe = Join-Path $Root 'Sinemood.exe'
$stremioNames = $Watch      # Stremio 5 ve Stremio 4 işlem adları
$graceSeconds = $Grace      # Stremio kapandıktan sonra bekleme (sn)
$script:proc = $null
$script:restarts = @()
$script:quitting = $false
$script:manualUntil = [datetime]::MinValue          # ayar sayfası için geçici çalışma
$script:lastStremio = [datetime]::MinValue
$script:openWhenReady = $false
$script:updateNotified = $false

function Server-Running { return ($script:proc -and -not $script:proc.HasExited) }

function Start-Server {
    if (Server-Running) { return }
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    if (Test-Path $exe) { $psi.FileName = $exe }
    else { $psi.FileName = 'node'; $psi.Arguments = 'src\server.js' }
    $psi.WorkingDirectory = $Root
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $script:proc = [System.Diagnostics.Process]::Start($psi)
}

function Stop-Server {
    if (-not (Server-Running)) { return }
    try { Invoke-RestMethod -Method Post -Uri "$base/api/shutdown" -Headers @{ 'x-izleme' = '1' } -TimeoutSec 3 | Out-Null } catch {}
    if (-not $script:proc.WaitForExit(4000)) { try { $script:proc.Kill() } catch {} }
    $script:proc = $null
}

function Server-Ready {
    try { Invoke-RestMethod -Uri "$base/api/ping" -TimeoutSec 1 | Out-Null; return $true } catch { return $false }
}

function Request-Settings {
    $script:manualUntil = (Get-Date).AddMinutes(30)
    Start-Server
    $script:openWhenReady = $true
}

$icon = New-Object System.Windows.Forms.NotifyIcon
try {
    if (Test-Path $exe) { $icon.Icon = [System.Drawing.Icon]::ExtractAssociatedIcon($exe) }
    else { $icon.Icon = [System.Drawing.SystemIcons]::Application }
} catch { $icon.Icon = [System.Drawing.SystemIcons]::Application }
$icon.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$statusItem = $menu.Items.Add('')
$statusItem.Enabled = $false
[void]$menu.Items.Add('-')
$open = $menu.Items.Add((Tx 'Ayarları aç' 'Open settings'))
$open.Font = New-Object System.Drawing.Font($open.Font, [System.Drawing.FontStyle]::Bold)
$open.add_Click({ Request-Settings })
$restart = $menu.Items.Add((Tx 'Yeniden başlat' 'Restart'))
$restart.add_Click({ Stop-Server; Start-Server })
$logs = $menu.Items.Add((Tx 'Kayıtları göster' 'Show log'))
$logs.add_Click({ $f = Join-Path $dataDir 'sunucu.log'; if (Test-Path $f) { Start-Process notepad.exe $f } })
[void]$menu.Items.Add('-')
$quit = $menu.Items.Add((Tx 'Kapat (bir sonraki açılışa kadar)' 'Quit (until next sign-in)'))
$quit.add_Click({
    $script:quitting = $true
    Stop-Server
    $icon.Visible = $false
    [System.Windows.Forms.Application]::Exit()
})
$icon.ContextMenuStrip = $menu
$icon.add_DoubleClick({ Request-Settings })

function Update-Status {
    $txt = if (Server-Running) { Tx 'Çalışıyor' 'Running' } else { Tx 'Stremio bekleniyor' 'Waiting for Stremio' }
    $statusItem.Text = (Tx 'Durum: ' 'Status: ') + $txt
    $icon.Text = 'Sinemood – ' + $txt
}

if ($OpenSettings) { Request-Settings }

# Her saniye: Stremio açık mı? Ayar sayfası istendi mi? Sunucu çöktü mü?
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 1000
$timer.add_Tick({
    if ($script:quitting) { return }
    $now = Get-Date

    if (Test-Path $flag) { Remove-Item $flag -Force -ErrorAction SilentlyContinue; Request-Settings }

    $stremio = Get-Process -Name $stremioNames -ErrorAction SilentlyContinue
    if ($stremio) { $script:lastStremio = $now }
    $wanted = $stremio -or ($now -lt $script:manualUntil) -or (($now - $script:lastStremio).TotalSeconds -lt $graceSeconds)

    if ($wanted -and -not (Server-Running)) {
        if ($script:proc -and $script:proc.HasExited -and $script:proc.ExitCode -eq 3) {
            # başka bir kopya bu portu kullanıyor; dokunma
        } else {
            $script:restarts = @($script:restarts | Where-Object { ($now - $_).TotalSeconds -lt 60 }) + $now
            if ($script:restarts.Count -le 5) { Start-Server }
            elseif ($script:restarts.Count -eq 6) {
                $icon.ShowBalloonTip(5000, 'Sinemood', (Tx 'Eklenti tekrar tekrar kapanıyor. "Kayıtları göster" ile hataya bak.' 'The addon keeps crashing. Check "Show log".'), 'Error')
            }
        }
    } elseif (-not $wanted -and (Server-Running)) {
        Stop-Server
    }

    if ($script:openWhenReady -and (Server-Running) -and (Server-Ready)) {
        $script:openWhenReady = $false
        Start-Process $settingsUrl
    }

    if ((Server-Running) -and -not $script:updateNotified -and $now.Second -eq 30 -and $now.Minute % 30 -eq 0) {
        try {
            $st = Invoke-RestMethod -Uri "$base/api/status" -Headers @{ 'x-izleme' = '1' } -TimeoutSec 2
            if ($st.update) {
                $script:updateNotified = $true
                $icon.ShowBalloonTip(8000, 'Sinemood', ((Tx 'Yeni sürüm var: ' 'New version: ') + $st.update.version), 'Info')
            }
        } catch {}
    }
    Update-Status
})
Update-Status
$timer.Start()

[System.Windows.Forms.Application]::Run()
$mutex.ReleaseMutex()
