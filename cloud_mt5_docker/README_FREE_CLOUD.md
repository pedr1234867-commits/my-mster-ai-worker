# $0 Free 24/7 Cloud Exness MT5 Worker (Hugging Face Spaces + GitHub Actions)

Run your entire **Personal Master AI Worker & Exness MT5 Demo Trading Bot** 100% in the free cloud **24/7/365**—with your personal laptop turned completely off and zero Command Prompt windows open.

---

## Architecture Overview ($0/Month Stack)

| Layer | Free Cloud Host | Role |
| :--- | :--- | :--- |
| **1. Mobile/Desktop Dashboard & API** | **Vercel (Free Hobby)** | Hosts your Owner-Locked Command Center, `/api/worker/analyze`, `/api/tasks/cron`, and the **Built-In AI Website Builder** |
| **2. Database & Realtime State** | **Supabase (Free Tier)** | Stores signals, live MT5 open positions, trade history, logs, and tasks behind strict RLS |
| **3. 24/7 Cloud Market Scanner** | **GitHub Actions (`.github/workflows/market-cron.yml`)** | Pings `/api/worker/analyze` & `/api/tasks/cron` every 5 minutes 24/7 using `CRON_SECRET` |
| **4. 24/7 Headless MT5 Executor** | **Hugging Face Spaces (Free Docker 2 vCPU / 16 GB RAM)** | Runs `Xvfb` + `Wine64` + Exness MetaTrader 5 + `bot_worker.py` + Health Server on port `7860` |

---

## Part 1: Enable the 24/7 GitHub Actions Market Scanner

1. Open your GitHub repository: `https://github.com/pedr1234867-commits/my-mster-ai-worker`
2. Go to **Settings → Secrets and variables → Actions → New repository secret** and add:
   - **`APP_URL`**: Your live Vercel URL (e.g., `https://my-mster-ai-worker.vercel.app`)
   - **`CRON_SECRET`**: The exact same `CRON_SECRET` you placed in Vercel Environment Variables
3. Click the **Actions** tab on GitHub → select **24/7 Cloud AI Market Scanner & Cron Worker** → click **Enable workflow** / **Run workflow** once to test immediately!

---

## Part 2: Deploy `cloud_mt5_docker/` on Hugging Face Spaces ($0 Free)

Hugging Face Spaces provides a free **2 vCPU / 16 GB RAM Docker container** that stays up around the clock when backed by a health endpoint on port `7860`.

### Step 1 — Create a New Private/Restricted Docker Space
1. Sign in at [huggingface.co/spaces](https://huggingface.co/spaces) and click **Create new Space**.
2. Choose:
   - **Space name**: `exness-mt5-demo-worker`
   - **Select the Space SDK**: **Docker** → **Blank**
   - **Space hardware**: **CPU basic · 2 vCPU · 16 GB · FREE**
   - **Visibility**: **Private** (or Public if you want external uptime pinger access—zero credentials or account numbers are ever exposed by `health_server.py`).
3. Click **Create Space**.

### Step 2 — Upload the 5 Files from `cloud_mt5_docker/`
In your new Space, click **Files → Add file → Upload files** and upload all files inside `cloud_mt5_docker/`:
- `Dockerfile`
- `start.sh`
- `health_server.py`
- `bot_worker.py`
- `requirements.txt`

*(Make sure `sdk: docker` and `app_port: 7860` are in the Space's `README.md` YAML header—Hugging Face sets `app_port: 7860` automatically for Docker Spaces).*

### Step 3 — Add Your Encrypted Space Secrets (Settings → Variables and secrets)
In your Hugging Face Space, go to **Settings → Variables and secrets → New secret** and add:

| Secret Name | Value |
| :--- | :--- |
| `DEMO_ONLY` | `true` |
| `SUPABASE_URL` | `https://your-project-id.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase `service_role` secret key |
| `EXNESS_MT5_LOGIN` | Exness Demo login ID: `475060612` |
| `EXNESS_MT5_PASSWORD` | Your Exness Demo Account Password |
| `EXNESS_MT5_SERVER` | Exness Demo server: `Exness-MT5Trial15` |

### Step 4 — Keep Container Awake 24/7
- Once built, your Space will show **`Running`** and serve `{"status": "healthy", "demo_mode_locked": true}` on port `7860`.
- *(Optional Prevent-Sleep Tip)*: Add your Space's `/health` URL (or embed URL) to a free [cron-job.org](https://cron-job.org) monitor every 15 minutes so Hugging Face never idles the container after 48 hours of inactivity.
