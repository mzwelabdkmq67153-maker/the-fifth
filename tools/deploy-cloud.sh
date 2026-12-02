#!/usr/bin/env bash
# 第五子 · 云服务器一键部署（Ubuntu/Debian/CentOS 通用）
# 用法：bash deploy-cloud.sh          # 默认 8080
#       PORT=9000 bash deploy-cloud.sh
set -euo pipefail

REPO="https://github.com/mzwelabdkmq67153-maker/the-fifth.git"
TARBALL="https://codeload.github.com/mzwelabdkmq67153-maker/the-fifth/tar.gz/refs/heads/main"
APPDIR="/opt/the-fifth"
PORT="${PORT:-8080}"

SUDO=""
if [ "$(id -u)" -ne 0 ]; then SUDO="sudo"; fi

echo "== 1/5 拉取代码到 $APPDIR"
$SUDO mkdir -p /opt
$SUDO chown "$(id -un)" /opt 2>/dev/null || true
if [ -d "$APPDIR/.git" ]; then
  git -C "$APPDIR" pull --ff-only || true
elif command -v git >/dev/null 2>&1; then
  git clone --depth 1 "$REPO" "$APPDIR"
else
  curl -fL "$TARBALL" -o /tmp/fifth.tar.gz
  $SUDO mkdir -p "$APPDIR"
  $SUDO tar -xzf /tmp/fifth.tar.gz -C "$APPDIR" --strip-components=1
  $SUDO chown -R "$(id -un)" "$APPDIR"
fi

echo "== 2/5 检查 Node.js"
if ! command -v node >/dev/null 2>&1; then
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO bash -
    $SUDO apt-get install -y nodejs
  elif command -v dnf >/dev/null 2>&1; then
    curl -fsSL https://rpm.nodesource.com/setup_20.x | $SUDO bash -
    $SUDO dnf install -y nodejs
  elif command -v yum >/dev/null 2>&1; then
    curl -fsSL https://rpm.nodesource.com/setup_20.x | $SUDO bash -
    $SUDO yum install -y nodejs
  else
    echo "没有可用的包管理器，请手动安装 Node.js 18+ 后重跑"; exit 1
  fi
fi
node -v

echo "== 3/5 注册后台服务（开机自启 + 崩溃自拉起）"
NODE_BIN="$(command -v node)"
HAS_SYSTEMD=1
if ! command -v systemctl >/dev/null 2>&1 || [ "$(ps -p 1 -o comm= 2>/dev/null)" != "systemd" ]; then HAS_SYSTEMD=0; fi
if [ "$HAS_SYSTEMD" = "1" ]; then
$SUDO tee /etc/systemd/system/the-fifth.service >/dev/null <<EOF
[Unit]
Description=The Fifth room server
After=network.target

[Service]
Type=simple
User=$(id -un)
WorkingDirectory=$APPDIR
ExecStart=$NODE_BIN server/server.js --port $PORT
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
$SUDO systemctl daemon-reload
  $SUDO systemctl enable --now the-fifth.service
else
  echo "    当前环境没有 systemd（容器/沙箱），改用 nohup 后台运行"
  pkill -f "server/server.js --port $PORT" 2>/dev/null || true
  cd "$APPDIR" && nohup "$NODE_BIN" server/server.js --port "$PORT" > "$APPDIR/run.log" 2>&1 &
fi

echo "== 4/5 放行本机防火墙端口"
if command -v ufw >/dev/null 2>&1; then $SUDO ufw allow "${PORT}/tcp" || true; fi
if command -v firewall-cmd >/dev/null 2>&1; then
  $SUDO firewall-cmd --add-port="${PORT}/tcp" --permanent && $SUDO firewall-cmd --reload || true
fi

echo "== 5/5 自检"
sleep 2
curl -sS -o /dev/null -w "本机自检 HTTP %{http_code}\n" "http://127.0.0.1:${PORT}/" || true
IP="$(curl -s --max-time 6 https://api.ipify.org || echo '<你的公网IP>')"
echo ""
echo "部署完成"
echo "对战地址： http://${IP}:${PORT}/"
echo "还差一步：去云厂商控制台的安全组/防火墙里放行 TCP ${PORT}。"
echo "管理命令： systemctl status the-fifth | systemctl restart the-fifth | journalctl -u the-fifth -f"
