#!/bin/sh
rm -f /tmp/.X99-lock
Xvfb :99 -screen 0 1024x768x16 &
sleep 2
python3 -m http.server ${PORT:-10000} &
mkdir -p "/root/.wine/drive_c/Program Files/MetaTrader 5"
if [ -f /app/mt5_executor/mt5_bin/part1.bin ]; then
  cat /app/mt5_executor/mt5_bin/part1.bin /app/mt5_executor/mt5_bin/part2.bin > /tmp/mt5.zip
  unzip -oq /tmp/mt5.zip -d "/root/.wine/drive_c/Program Files/MetaTrader 5"
  rm -f /tmp/mt5.zip
fi
MT5_EXE="/root/.wine/drive_c/Program Files/MetaTrader 5/terminal64.exe"
echo "Found_MT5=$MT5_EXE"
wine "$MT5_EXE" /portable &
sleep 15
export MT5_TERMINAL_PATH="Z:$MT5_EXE"
exec wine /root/.wine/drive_c/Python38/python.exe -u /app/mt5_executor/bot_worker.py
