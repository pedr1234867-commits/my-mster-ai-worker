#!/usr/bin/env bash
set -euo pipefail

echo "=================================================================="
echo " 24/7 FREE CLOUD EXNESS MT5 DEMO WORKER (Headless Linux + Wine64) "
echo "=================================================================="

# 1. Enforce DEMO_ONLY=true at container startup before touching Wine or MT5
if [ "${DEMO_ONLY:-true}" != "true" ]; then
  echo "[FATAL] DEMO_ONLY must be 'true'. Refusing to start container!"
  exit 1
fi

write_status() {
  printf '{"state":"%s","timestamp":"%s"}\n' "$1" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > /tmp/mt5_worker_status.json
}

write_status "STARTING_HEALTH_SERVER"

# 2. Start Hugging Face Spaces Health Check Web Server on Port 7860 Immediately
python3 /home/user/app/health_server.py &
HEALTH_PID=$!

# 3. Launch Virtual Framebuffer X11 Display (:99) for Headless MetaTrader 5 GUI
write_status "STARTING_XVFB_DISPLAY"
rm -f /tmp/.X99-lock
Xvfb :99 -screen 0 1280x1024x24 -ac +extension GLX +render -noreset &
sleep 2

# 4. Initialize Wine64 Prefix & Install Windows Python 3.11 (First Boot Only)
WIN_PY_EXE="$WINEPREFIX/drive_c/Python311/python.exe"
if [ ! -f "$WIN_PY_EXE" ]; then
  echo "[INIT] Initializing Wine64 prefix & installing Windows Python 3.11..."
  write_status "INSTALLING_WINDOWS_PYTHON_IN_WINE"
  wineboot --init
  sleep 3
  wine /home/user/installers/python-installer.exe /quiet InstallAllUsers=0 TargetDir="C:\\Python311" PrependPath=1 Include_test=0
  sleep 5
  wine "$WIN_PY_EXE" -m pip install --upgrade pip
  wine "$WIN_PY_EXE" -m pip install --no-cache-dir -r /home/user/app/requirements.txt
fi

# 5. Install MetaTrader 5 Terminal inside Wine (First Boot Only)
MT5_EXE="$WINEPREFIX/drive_c/Program Files/MetaTrader 5/terminal64.exe"
if [ ! -f "$MT5_EXE" ]; then
  echo "[INIT] Installing headless MetaTrader 5 terminal..."
  write_status "INSTALLING_MT5_TERMINAL"
  wine /home/user/installers/mt5setup.exe /auto &
  MT5_SETUP_PID=$!
  # Wait up to 90s for silent installer to populate terminal64.exe
  for i in $(seq 1 45); do
    if [ -f "$MT5_EXE" ]; then
      break
    fi
    sleep 2
  done
  kill "$MT5_SETUP_PID" 2>/dev/null || true
fi

export EXNESS_MT5_PATH="C:\\Program Files\\MetaTrader 5\\terminal64.exe"

# 6. Launch MT5 Terminal in Background (Minimized / Portable Demo Login)
echo "[MT5] Launching headless Exness MT5 Terminal..."
write_status "LAUNCHING_EXNESS_MT5_TERMINAL"
wine "$MT5_EXE" /portable &
sleep 10

# 7. Fault-Tolerant 24/7 Watchdog Loop for bot_worker.py
echo "[WORKER] Starting 24/7 bot_worker.py watchdog loop..."
while true; do
  write_status "RUNNING_24X7_DEMO_EXECUTOR"
  wine "$WIN_PY_EXE" /home/user/app/bot_worker.py || true
  write_status "RESTARTING_WORKER_AFTER_BACKOFF"
  echo "[WATCHDOG] bot_worker.py exited — restarting in 5 seconds..."
  sleep 5
done
