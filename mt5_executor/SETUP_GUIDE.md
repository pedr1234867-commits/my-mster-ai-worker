# 24/7 Exness MT5 Python Executor & Windows Cloud VPS Setup Guide

This guide walks you step-by-step through deploying the **24/7 Exness MT5 Python Executor** (`mt5_executor/bot_worker.py`) on a **Windows PC** or **24/7 Windows Cloud VPS** so your trading execution runs continuously even when your personal laptop or phone is turned off.

---

## 1. Architecture & Safety Guarantees

1. **100% Owner-Only Private Access**:
   - The Next.js Mobile & Desktop Command Center is locked behind your server-verified **Owner Email + Password + 6-digit Master PIN** (`HttpOnly` HMAC-SHA256 signed session cookie).
   - Zero API keys, Supabase service keys, or MT5 credentials are ever sent to the browser.
2. **Strict Exness Demo-Only Hardware & Software Lock**:
   - `DEMO_ONLY=true` is enforced at startup AND before every single order.
   - `bot_worker.py` inspects `mt5.account_info().trade_mode == mt5.ACCOUNT_TRADE_MODE_DEMO`. If you accidentally log into a real account in the MT5 terminal, the worker logs a `CRITICAL` security event, refuses to place any trades, and shuts down immediately.
3. **Auto-Symbol Suffix Resolution**:
   - Automatically maps `XAUUSD`, `EURUSD`, `GBPUSD`, and `BTCUSD` to your Exness server's exact contract symbol (`XAUUSDm`, `EURUSDm`, `GBPUSDm`, `BTCUSDm`, or raw `XAUUSD`).
4. **Institutional Risk Controls**:
   - **1.0% Risk Per Trade** calculated dynamically from Stop-Loss distance and tick value.
   - **Mandatory SL & TP** (1:2 Risk-Reward based on 14-period ATR volatility) attached to every order.
   - **5.0% Daily Max Loss Circuit Breaker** automatically closes open trades and pauses the AI Worker for the UTC day if reached.

---

## 2. Database Setup (Supabase)

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** -> **New Query**, paste the entire contents of `supabase_schema.sql`, and click **Run**.
3. Go to **Project Settings -> API** and copy:
   - `Project URL` -> `SUPABASE_URL`
   - `service_role` secret -> `SUPABASE_SERVICE_ROLE_KEY` (keep strictly private/server-side).

---

## 3. Windows PC / 24/7 Windows Cloud VPS Setup

To keep MT5 executing 24/7 while your personal laptop is off, provision a lightweight Windows Server 2022 VPS (2 vCPU / 4 GB RAM on AWS Lightsail, Hetzner/Contabo, Vultr, or Exness VPS).

### Step 3.1 — Install Exness MetaTrader 5 Terminal
1. Download and install the **Exness MetaTrader 5** terminal on your Windows VPS.
2. Use the configured Exness Demo account `475060612` on server `Exness-MT5Trial15`.
3. In MT5, go to **Tools -> Options -> Expert Advisors** and check:
   - `[x] Allow algorithmic trading`
4. Leave the MT5 terminal open and minimized.

### Step 3.2 — Install Python 3.11+ (64-bit) on Windows
1. Download Python 3.11+ (64-bit Windows installer) from [python.org](https://www.python.org/downloads/windows/).
2. Check **"Add Python to PATH"** during installation.
3. Copy the `mt5_executor/` folder onto your Windows VPS (e.g., `C:\exness_worker\mt5_executor`).

### Step 3.3 — Install Dependencies & Configure `.env`
Open **PowerShell** inside `C:\exness_worker\mt5_executor`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create `C:\exness_worker\mt5_executor\.env`:

```env
DEMO_ONLY=true
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
EXNESS_MT5_LOGIN=475060612
EXNESS_MT5_PASSWORD=YourExnessDemoPassword
EXNESS_MT5_SERVER=Exness-MT5Trial15
# Optional if multiple terminals installed:
# EXNESS_MT5_PATH=C:\Program Files\MetaTrader 5 EXNESS\terminal64.exe
```

*(Optional Encrypted Password Mode)*: Generate a Fernet key with Python (`Fernet.generate_key()`), encrypt your MT5 password, set `MT5_FERNET_KEY=...` in Windows System Environment Variables, and store `EXNESS_MT5_PASSWORD=ENC:<cipher_token>` in `.env`.

### Step 3.4 — Run & Auto-Restart 24/7 via Windows Task Scheduler / NSSM
Test interactively first:

```powershell
python bot_worker.py
```

You should see:
- `[INFO] Exness Demo verified & symbols auto-detected: {'XAUUSD': 'XAUUSDm', 'EURUSD': 'EURUSDm', ...}`
- Live account Equity, Balance, and Open Positions updating every 2 seconds on your Next.js Command Center.

To run 24/7 automatically across VPS reboots using **Task Scheduler**:
1. Open **Task Scheduler** -> **Create Task...**
2. Name: `ExnessMT5MasterWorker`
3. Check **Run whether user is logged on or not** (or **Run only when user is logged on** if MT5 GUI session runs under auto-logon) and **Run with highest privileges**.
4. **Triggers**: At log on + Repeat task every `5 minutes` indefinitely (if not already running).
5. **Actions**:
   - Program/script: `C:\exness_worker\mt5_executor\.venv\Scripts\python.exe`
   - Arguments: `bot_worker.py`
   - Start in: `C:\exness_worker\mt5_executor`
6. **Settings**: Check *If the task fails, restart every: 1 minute*.

---

## 4. Deploying the Next.js Command Center + Cloud Cron (Vercel)

1. Push this repository to a **Private GitHub Repository**.
2. Import into **Vercel** and add the server-only environment variables from `.env.example`:
   - `OWNER_EMAIL`
   - `OWNER_PASSWORD`
   - `OWNER_MASTER_PIN`
   - `AUTH_SESSION_SECRET`
   - `CRON_SECRET`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `EXNESS_DEMO_ONLY=true`
3. `vercel.json` automatically configures:
   - `/api/worker/analyze` (`* * * * *` — every minute AI multi-timeframe market scan)
   - `/api/tasks/cron` (`*/5 * * * *` — executes your scheduled Personal AI Worker Tasks & webhooks)
