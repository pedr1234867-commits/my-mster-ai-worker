#!/bin/sh 
rm -f /tmp/.X99-lock 
Xvfb :99 -screen 0 1024x768x16 & 
sleep 2 
python3 -m http.server ${PORT:-10000} & 
MT5_EXE=$(find /root/.wine -name terminal64.exe 2>/dev/null | head -n 1) 
echo "Found_MT5=$MT5_EXE" 
if [ -n "$MT5_EXE" ]; then wine "$MT5_EXE" /portable & sleep 12; export MT5_TERMINAL_PATH="Z:$MT5_EXE"; fi 
exec wine /root/.wine/drive_c/Python38/python.exe -u /app/mt5_executor/bot_worker.py
