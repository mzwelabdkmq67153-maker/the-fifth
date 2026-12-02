# 第五子 · 公网联机一键启动（cpolar 内网穿透）
# 用法：pwsh -File tools\go-public.ps1          # 默认 8080
#       pwsh -File tools\go-public.ps1 -Port 9000
param([int]$Port = 8080)

$cpolar = @(
  (Join-Path $PSScriptRoot 'bin\cpolar.exe'),
  "$env:USERPROFILE\cpolar\cpolar.exe",
  "C:\Users\$env:USERNAME\AppData\Local\Temp\cpolar\x\cpolar\cpolar.exe"
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

if (-not $cpolar) {
  Write-Output "没找到 cpolar.exe。请把 cpolar.exe 放到 tools\bin\ 或 %USERPROFILE%\cpolar\。"
  exit 1
}

$alive = $false
try { $null = Invoke-WebRequest "http://127.0.0.1:$Port/" -UseBasicParsing -TimeoutSec 3; $alive = $true } catch {}
if (-not $alive) {
  Write-Output "对战服没在 $Port 端口运行，请先开一个终端执行：node server/server.js --port $Port"
  exit 1
}

$log = Join-Path $PSScriptRoot 'public.log'
Remove-Item $log -ErrorAction SilentlyContinue
$proc = Start-Process -FilePath $cpolar -ArgumentList 'http', "$Port", '--log=stdout' -RedirectStandardOutput $log -RedirectStandardError ($log + '.err') -PassThru
Write-Output "cpolar 已启动 (PID $($proc.Id))，正在申请公网地址..."

$url = $null
for ($i = 0; $i -lt 45; $i++) {
  Start-Sleep -Milliseconds 800
  if (Test-Path $log) {
    $m = [regex]::Match((Get-Content $log -Raw -ErrorAction SilentlyContinue), 'https://[a-z0-9-]+\.cpolar\.(cn|top|io)')
    if ($m.Success) { $url = $m.Value; break }
  }
}

if ($url) {
  Write-Output ''
  Write-Output "公网地址：$url"
  Write-Output "把这条地址发给对手，双方都用它打开 → 模式选在线对战 → 一方建房，另一方输 4 位房间码。"
} else {
  Write-Output ''
  Write-Output "30 秒内没拿到公网地址。多半是出网被代理拦住了，看日志：$log"
  Write-Output "如果是 atlas_tun（全局 TUN 代理），先关掉它或在客户端把 *.cpolar.com / *.cpolar.cn 设成直连。"
}
