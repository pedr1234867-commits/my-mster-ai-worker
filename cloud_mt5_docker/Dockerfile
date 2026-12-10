# ==============================================================================
# 24/7 FREE CLOUD EXNESS MT5 DEMO WORKER (Hugging Face Spaces Docker Container)
# Stack: Debian Bookworm + Xvfb (Headless Display) + Wine64 + Windows Python +
#        Exness MetaTrader 5 Terminal + bot_worker.py + Health Server (:7860)
# ==============================================================================
FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    DISPLAY=:99 \
    WINEARCH=win64 \
    WINEPREFIX=/home/user/.wine \
    WINEDEBUG=-all \
    PYTHONUNBUFFERED=1 \
    PORT=7860 \
    DEMO_ONLY=true

# 1. Enable multi-arch (i386 required by Wine installer) & install headless Wine + Xvfb
RUN dpkg --add-architecture i386 && \
    apt-get update && \
    apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      wget \
      gnupg2 \
      xvfb \
      xauth \
      cabextract \
      unzip \
      procps \
      python3 \
      python3-pip \
      wine \
      wine64 \
      wine32 \
      winbind && \
    rm -rf /var/lib/apt/lists/*

# 2. Create non-root user uid=1000 (Required by Hugging Face Spaces Docker runtime)
RUN useradd -m -u 1000 user
WORKDIR /home/user/app

# 3. Copy MT5 Python Worker & Cloud Launcher Scripts
COPY --chown=user:user bot_worker.py /home/user/app/bot_worker.py
COPY --chown=user:user requirements.txt /home/user/app/requirements.txt
COPY --chown=user:user health_server.py /home/user/app/health_server.py
COPY --chown=user:user start.sh /home/user/app/start.sh

RUN chmod +x /home/user/app/start.sh

USER user

# 4. Pre-download Windows Python 3.11 embeddable/installer & MetaTrader 5 Setup
#    (Installed inside Wine prefix on first container boot so image stays clean & fast)
RUN mkdir -p /home/user/installers && \
    curl -fsSL "https://www.python.org/ftp/python/3.11.9/python-3.11.9-amd64.exe" \
      -o /home/user/installers/python-installer.exe && \
    curl -fsSL "https://download.mql5.com/cdn/web/metaquotes.software.corp/mt5/mt5setup.exe" \
      -o /home/user/installers/mt5setup.exe

# Hugging Face Spaces mandatory web port
EXPOSE 7860

CMD ["/home/user/app/start.sh"]
