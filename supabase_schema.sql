-- ============================================================================
-- PERSONAL MASTER AI WORKER & 24/7 EXNESS MT5 TRADING SYSTEM
-- Supabase PostgreSQL Schema (Strict Server-Side Service Role RLS Locked)
-- ============================================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. SYSTEM CONTROL & EXNESS DEMO TELEMETRY (Singleton Row id = 1)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.worker_control (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    ai_worker_running BOOLEAN NOT NULL DEFAULT TRUE,
    demo_mode_locked BOOLEAN NOT NULL DEFAULT TRUE CHECK (demo_mode_locked = TRUE),
    emergency_close_all BOOLEAN NOT NULL DEFAULT FALSE,
    risk_per_trade_pct NUMERIC(5,2) NOT NULL DEFAULT 1.00,
    max_daily_loss_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00,
    circuit_breaker_tripped BOOLEAN NOT NULL DEFAULT FALSE,
    account_login TEXT NOT NULL DEFAULT 'Exness-MT5Trial15 #475060612',
    account_server TEXT NOT NULL DEFAULT 'Exness-MT5Trial15',
    trade_mode TEXT NOT NULL DEFAULT 'ACCOUNT_TRADE_MODE_DEMO',
    balance NUMERIC(14,2) NOT NULL DEFAULT 10000.00,
    equity NUMERIC(14,2) NOT NULL DEFAULT 10000.00,
    day_start_equity NUMERIC(14,2) NOT NULL DEFAULT 10000.00,
    margin_free NUMERIC(14,2) NOT NULL DEFAULT 10000.00,
    todays_pnl_usd NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    todays_pnl_pct NUMERIC(6,2) NOT NULL DEFAULT 0.00,
    win_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00,
    mt5_heartbeat_at TIMESTAMPTZ,
    ai_last_scan_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.worker_control (id, ai_worker_running, demo_mode_locked, emergency_close_all)
VALUES (1, TRUE, TRUE, FALSE)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.worker_control ALTER COLUMN account_login SET DEFAULT 'Exness-MT5Trial15 #475060612';
ALTER TABLE public.worker_control ALTER COLUMN account_server SET DEFAULT 'Exness-MT5Trial15';
UPDATE public.worker_control
SET account_login = 'Exness-MT5Trial15 #475060612', account_server = 'Exness-MT5Trial15'
WHERE id = 1;

-- ----------------------------------------------------------------------------
-- 2. AI MARKET SIGNALS TABLE (15m & 1h EMA 20/50/200 + RSI + ATR 1:2 RR)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.signals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    symbol TEXT NOT NULL,                    -- XAUUSD, EURUSD, GBPUSD, BTCUSD
    timeframe TEXT NOT NULL,                 -- 15m or 1h
    direction TEXT NOT NULL CHECK (direction IN ('BUY', 'SELL', 'NEUTRAL')),
    entry_price NUMERIC(16,5) NOT NULL,
    stop_loss NUMERIC(16,5) NOT NULL,
    take_profit NUMERIC(16,5) NOT NULL,
    atr_value NUMERIC(16,5) NOT NULL,
    rsi_14 NUMERIC(6,2) NOT NULL,
    ema_20 NUMERIC(16,5) NOT NULL,
    ema_50 NUMERIC(16,5) NOT NULL,
    ema_200 NUMERIC(16,5) NOT NULL,
    risk_reward TEXT NOT NULL DEFAULT '1:2',
    confidence_score INTEGER NOT NULL CHECK (confidence_score BETWEEN 0 AND 100),
    strategy_used TEXT NOT NULL DEFAULT 'Multi-Timeframe Confluence (H1 + M15)',
    confluence_count INTEGER NOT NULL DEFAULT 3,
    rationale TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'EXECUTED', 'SKIPPED', 'FILTERED', 'REJECTED', 'EXPIRED')),
    mt5_ticket BIGINT,
    executed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_signals_status_created ON public.signals (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_signals_symbol_created ON public.signals (symbol, created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. ACTIVE OPEN POSITIONS (Synced every 2 seconds by Python MT5 Worker)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.open_positions (
    ticket BIGINT PRIMARY KEY,
    symbol TEXT NOT NULL,
    mt5_symbol TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
    volume NUMERIC(10,2) NOT NULL,
    open_price NUMERIC(16,5) NOT NULL,
    current_price NUMERIC(16,5) NOT NULL,
    stop_loss NUMERIC(16,5) NOT NULL,
    take_profit NUMERIC(16,5) NOT NULL,
    profit_usd NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    swap_usd NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    magic_number INTEGER NOT NULL DEFAULT 202605,
    comment TEXT,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. CLOSED TRADE HISTORY (Synced from MT5 History Deals)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trade_history (
    ticket BIGINT PRIMARY KEY,
    symbol TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
    volume NUMERIC(10,2) NOT NULL,
    entry_price NUMERIC(16,5) NOT NULL,
    close_price NUMERIC(16,5) NOT NULL,
    stop_loss NUMERIC(16,5),
    take_profit NUMERIC(16,5),
    pnl_usd NUMERIC(14,2) NOT NULL,
    pnl_pct NUMERIC(6,2) NOT NULL DEFAULT 0.00,
    result TEXT NOT NULL CHECK (result IN ('WIN', 'LOSS', 'BREAKEVEN')),
    strategy_used TEXT DEFAULT 'Multi-Timeframe Confluence (H1 + M15)',
    close_reason TEXT NOT NULL DEFAULT 'TP/SL',
    opened_at TIMESTAMPTZ NOT NULL,
    closed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trade_history_closed_at ON public.trade_history (closed_at DESC);

-- ----------------------------------------------------------------------------
-- 5. PERSONAL AI WORKER TASKS & CLOUD AUTOMATION
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.automation_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('MARKET_BRIEFING', 'PRICE_ALERT', 'ECOMMERCE_WEBHOOK', 'DAILY_PNL_REPORT', 'CUSTOM_AGENT')),
    schedule_cron TEXT NOT NULL DEFAULT '0 */4 * * *',
    target_channel TEXT NOT NULL DEFAULT 'Dashboard + Webhook',
    webhook_url TEXT,
    payload_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_run_at TIMESTAMPTZ,
    last_status TEXT DEFAULT 'IDLE',
    last_output TEXT,
    run_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. WORKER LOGS (AI Brain + MT5 Executor + Security + Mk Mentality Audit Trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.worker_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source TEXT NOT NULL CHECK (source IN ('AI_BRAIN', 'MT5_EXECUTOR', 'SECURITY', 'TASK_WORKER', 'EMERGENCY', 'WEB_BUILDER', 'LINK_INSPECTOR', 'MK_MENTALITY', 'MASTER_AGENT')),
    level TEXT NOT NULL CHECK (level IN ('INFO', 'SIGNAL', 'WARN', 'CRITICAL')),
    message TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_worker_logs_created_at ON public.worker_logs (created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. OWNER ENCRYPTED SECRETS VAULT (AES-256-GCM Server-Encrypted API Keys)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.owner_secrets_vault (
    secret_name TEXT PRIMARY KEY, -- GEMINI_API_KEY, OPENAI_API_KEY, GITHUB_PAT
    encrypted_value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8. BUILT-IN AI WEBSITE & APP BUILDER PROJECTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.builder_projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    prompt TEXT NOT NULL,
    provider TEXT NOT NULL CHECK (provider IN ('free_builtin', 'gemini', 'openai')),
    model TEXT NOT NULL,
    files JSONB NOT NULL DEFAULT '[]'::jsonb,
    preview_html TEXT NOT NULL DEFAULT '',
    repo_full_name TEXT,
    repo_url TEXT,
    vercel_deploy_url TEXT,
    is_private_repo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_builder_projects_created_at ON public.builder_projects (created_at DESC);

-- ----------------------------------------------------------------------------
-- 9. MK MENTALITY LESSONS (Self-Learning AI Post-Mortem & Mistake Blocker)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mk_mentality_lessons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trade_id BIGINT UNIQUE NOT NULL,
    symbol TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
    strategy_used TEXT NOT NULL DEFAULT 'Multi-Timeframe Confluence (H1 + M15)',
    result TEXT NOT NULL CHECK (result IN ('WIN', 'LOSS')),
    pnl NUMERIC(14,2) NOT NULL,
    reason_why TEXT NOT NULL,
    future_rule TEXT NOT NULL,
    mistake_signature TEXT NOT NULL,
    is_active_rule BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mk_mentality_active ON public.mk_mentality_lessons (is_active_rule, created_at DESC);

-- ----------------------------------------------------------------------------
-- 10. AUTONOMOUS AGENT SESSIONS (Arena-Style Agent Chat + Self-Upgrade History)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agent_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'BUILD_APP' CHECK (mode IN ('BUILD_APP', 'TASK_AGENT', 'SELF_UPGRADE_WORKER')),
    self_upgrade_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    target_repo TEXT,
    messages JSONB NOT NULL DEFAULT '[]'::jsonb,
    stages JSONB NOT NULL DEFAULT '[]'::jsonb,
    files JSONB NOT NULL DEFAULT '[]'::jsonb,
    preview_html TEXT NOT NULL DEFAULT '',
    commit_url TEXT,
    vercel_deploy_url TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_sessions_updated ON public.agent_sessions (updated_at DESC);

-- ----------------------------------------------------------------------------
-- Canonical Mk Mentality storage tables are defined by the idempotent migration below.

-- 12. STRICT OWNER-ONLY ROW LEVEL SECURITY (Zero Public Anon Access)
-- ----------------------------------------------------------------------------
ALTER TABLE public.worker_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.open_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.owner_secrets_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.builder_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mk_mentality_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_sessions ENABLE ROW LEVEL SECURITY;

-- Deny all anon / public client queries by default (no permissive policies for anon).
-- Next.js Backend API Routes & Python MT5 Executor authenticate exclusively via
-- server-side SUPABASE_SERVICE_ROLE_KEY which safely bypasses RLS on trusted servers.

-- Mk Second Brain real persistent storage + automatic MT5 journal.
-- Idempotent migration. Renames preserve any records already stored in the earlier OS tables.
DO $$ BEGIN
  IF to_regclass('public.mk_notes_memory') IS NULL AND to_regclass('public.mk_memory_entries') IS NOT NULL THEN
    ALTER TABLE public.mk_memory_entries RENAME TO mk_notes_memory;
  END IF;
  IF to_regclass('public.mk_tasks_projects') IS NULL AND to_regclass('public.mk_life_tasks') IS NOT NULL THEN
    ALTER TABLE public.mk_life_tasks RENAME TO mk_tasks_projects;
  END IF;
  IF to_regclass('public.mk_trading_journal') IS NULL AND to_regclass('public.mk_manual_trades') IS NOT NULL THEN
    ALTER TABLE public.mk_manual_trades RENAME TO mk_trading_journal;
  END IF;
  IF to_regclass('public.mk_products_os') IS NULL AND to_regclass('public.mk_ecom_products') IS NOT NULL THEN
    ALTER TABLE public.mk_ecom_products RENAME TO mk_products_os;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.mk_notes_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_type TEXT NOT NULL DEFAULT 'NOTE' CHECK (entry_type IN ('NOTE','DECISION','MISTAKE','LESSON','REVIEW')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT ARRAY['personal']::TEXT[],
  thinking_why TEXT DEFAULT '', risk_noted TEXT DEFAULT '', outcome_result TEXT DEFAULT '',
  lesson_learned TEXT DEFAULT '', ai_counter_view TEXT DEFAULT '',
  is_pinned_lesson BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.mk_notes_memory ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT ARRAY['personal']::TEXT[];
CREATE INDEX IF NOT EXISTS idx_mk_notes_memory_created ON public.mk_notes_memory(created_at DESC);

CREATE TABLE IF NOT EXISTS public.mk_tasks_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  horizon TEXT NOT NULL DEFAULT 'TODAY' CHECK (horizon IN ('TODAY','WEEK','MONTH')),
  project_name TEXT NOT NULL DEFAULT 'General',
  steps JSONB NOT NULL DEFAULT '[]'::JSONB,
  deadline TEXT, reminder_text TEXT, night_review TEXT DEFAULT '',
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.mk_tasks_projects ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE INDEX IF NOT EXISTS idx_mk_tasks_projects_horizon ON public.mk_tasks_projects(horizon, completed, created_at DESC);

CREATE TABLE IF NOT EXISTS public.mk_trading_journal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  position_id BIGINT UNIQUE,
  ticket BIGINT,
  entry_ticket BIGINT,
  close_ticket BIGINT,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('BUY','SELL')),
  volume NUMERIC(12,4) NOT NULL DEFAULT 0,
  entry_price NUMERIC(16,5) NOT NULL DEFAULT 0,
  exit_price NUMERIC(16,5),
  stop_loss NUMERIC(16,5),
  take_profit NUMERIC(16,5),
  strategy_used TEXT NOT NULL DEFAULT 'UNKNOWN',
  pnl_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  result TEXT NOT NULL DEFAULT 'OPEN' CHECK (result IN ('OPEN','WIN','LOSS','BREAKEVEN')),
  rule_compliance BOOLEAN NOT NULL DEFAULT FALSE,
  ai_lesson TEXT DEFAULT '',
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS position_id BIGINT;
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS ticket BIGINT;
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS entry_ticket BIGINT;
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS close_ticket BIGINT;
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS volume NUMERIC(12,4) NOT NULL DEFAULT 0;
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS exit_price NUMERIC(16,5);
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS take_profit NUMERIC(16,5);
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS strategy_used TEXT NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS pnl_usd NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS result TEXT NOT NULL DEFAULT 'OPEN';
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS rule_compliance BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS rule_followed BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS position_size NUMERIC(12,2) NOT NULL DEFAULT 0.01;
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS why_taken TEXT NOT NULL DEFAULT '';
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS ai_lesson TEXT DEFAULT '';
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
ALTER TABLE public.mk_trading_journal ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE UNIQUE INDEX IF NOT EXISTS idx_mk_trading_journal_position_id ON public.mk_trading_journal(position_id);
CREATE INDEX IF NOT EXISTS idx_mk_trading_journal_opened ON public.mk_trading_journal(opened_at DESC);

CREATE TABLE IF NOT EXISTS public.mk_products_os (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_name TEXT NOT NULL,
  product_link TEXT DEFAULT '',
  landed_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  ads_fees_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  units_sold INTEGER NOT NULL DEFAULT 0,
  ai_warning TEXT DEFAULT '',
  final_verdict TEXT NOT NULL DEFAULT 'TESTING',
  category TEXT NOT NULL DEFAULT 'E-commerce',
  platform TEXT NOT NULL DEFAULT 'ETSY',
  status TEXT NOT NULL DEFAULT 'IDEA',
  quantity_bought INTEGER NOT NULL DEFAULT 1,
  unit_product_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  shipping_customs_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  packaging_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  ads_spend_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  listing_fee_per_unit NUMERIC(12,2) NOT NULL DEFAULT 0.20,
  platform_payment_fee_per_unit NUMERIC(12,2) NOT NULL DEFAULT 0,
  customer_shipping_per_unit NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS landed_cost NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS quantity_bought INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS unit_product_cost NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS shipping_customs_total NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS packaging_total NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS ads_spend_total NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS listing_fee_per_unit NUMERIC(12,2) NOT NULL DEFAULT 0.20;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS platform_payment_fee_per_unit NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS customer_shipping_per_unit NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS ads_fees_total NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS units_sold INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.mk_products_os ADD COLUMN IF NOT EXISTS ai_warning TEXT DEFAULT '';
UPDATE public.mk_products_os
SET landed_cost = COALESCE(NULLIF(landed_cost, 0), unit_product_cost +
    COALESCE(shipping_customs_total, 0) / GREATEST(COALESCE(quantity_bought, 1), 1) +
    COALESCE(packaging_total, 0) / GREATEST(COALESCE(quantity_bought, 1), 1)),
    ads_fees_total = COALESCE(NULLIF(ads_fees_total, 0), COALESCE(ads_spend_total, 0) +
      COALESCE(units_sold, 0) * (COALESCE(listing_fee_per_unit, 0) +
      COALESCE(platform_payment_fee_per_unit, 0) + COALESCE(customer_shipping_per_unit, 0)))
WHERE landed_cost = 0 OR ads_fees_total = 0;
CREATE INDEX IF NOT EXISTS idx_mk_products_os_created ON public.mk_products_os(created_at DESC);

-- Existing `mk_mentality_lessons` remains the canonical, automatically-generated post-mortem table.
ALTER TABLE public.mk_mentality_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mk_notes_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mk_tasks_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mk_trading_journal ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mk_products_os ENABLE ROW LEVEL SECURITY;
NOTIFY pgrst, 'reload schema';

-- ----------------------------------------------------------------------------
-- 14. READ-ONLY LIVE DATA COMPATIBILITY VIEWS FOR THE AI ASK ENDPOINT
-- These expose existing MT5 tables as real account snapshots and a unified
-- open/closed trade ledger. They do not seed or fabricate any rows.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.account_snapshots WITH (security_invoker = true) AS
SELECT
    id,
    balance,
    equity,
    day_start_equity,
    margin_free,
    todays_pnl_usd,
    todays_pnl_pct,
    win_rate_pct,
    mt5_heartbeat_at AS captured_at,
    updated_at
FROM public.worker_control;

CREATE OR REPLACE VIEW public.trades WITH (security_invoker = true) AS
SELECT
    ticket,
    symbol,
    side,
    volume,
    entry_price,
    close_price AS exit_price,
    stop_loss,
    take_profit,
    pnl_usd,
    result,
    COALESCE(strategy_used, 'UNKNOWN') AS strategy_used,
    opened_at,
    closed_at,
    FALSE AS is_open
FROM public.trade_history
UNION ALL
SELECT
    ticket,
    symbol,
    side,
    volume,
    open_price AS entry_price,
    NULL::NUMERIC AS exit_price,
    stop_loss,
    take_profit,
    COALESCE(profit_usd, 0) + COALESCE(swap_usd, 0) AS pnl_usd,
    'OPEN'::TEXT AS result,
    CASE WHEN split_part(COALESCE(comment, ''), '|', 1) = 'AI'
         THEN COALESCE(NULLIF(split_part(comment, '|', 2), ''), 'UNKNOWN')
         ELSE 'UNKNOWN' END AS strategy_used,
    opened_at,
    NULL::TIMESTAMPTZ AS closed_at,
    TRUE AS is_open
FROM public.open_positions;

-- ----------------------------------------------------------------------------
-- 15. PHASE 12 — PERMANENT KNOWLEDGE BANK (Idempotent, Non-Destructive)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_knowledge_bank_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    knowledge_key TEXT UNIQUE NOT NULL,
    content_sha256 TEXT NOT NULL,
    category TEXT NOT NULL
        CHECK (category IN (
            'VERIFIED_LESSON',
            'DEMO_EXPERIENCE',
            'VALIDATED_RESEARCH',
            'UNVERIFIED_HYPOTHESIS',
            'REJECTED_FINDING',
            'OUTDATED_KNOWLEDGE'
        )),
    verification_tier TEXT NOT NULL
        CHECK (verification_tier IN (
            'VERIFIED_KNOWLEDGE',
            'UNVERIFIED_HYPOTHESIS',
            'REJECTED_FINDING',
            'OUTDATED_INFORMATION'
        )),
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    symbol TEXT,
    source_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
    evidence_references JSONB NOT NULL DEFAULT '[]'::jsonb,
    confidence_score NUMERIC(5,2) NOT NULL DEFAULT 0.00,
    current_version INTEGER NOT NULL DEFAULT 1,
    limitations TEXT NOT NULL DEFAULT '',
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    demo_only_locked BOOLEAN NOT NULL DEFAULT TRUE,
    auto_activation_blocked BOOLEAN NOT NULL DEFAULT TRUE,
    first_recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ai_knowledge_bank_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_id UUID NOT NULL REFERENCES public.ai_knowledge_bank_entries(id) ON DELETE RESTRICT,
    knowledge_key TEXT NOT NULL,
    version_number INTEGER NOT NULL,
    verification_tier TEXT NOT NULL,
    confidence_score NUMERIC(5,2) NOT NULL,
    change_type TEXT NOT NULL
        CHECK (change_type IN (
            'CREATED',
            'UPDATED',
            'TIER_PROMOTED',
            'TIER_DEMOTED',
            'MARKED_OUTDATED',
            'REJECTED'
        )),
    change_reason TEXT NOT NULL,
    changed_by TEXT NOT NULL DEFAULT 'PERMANENT_KNOWLEDGE_BANK',
    previous_sha256 TEXT,
    new_sha256 TEXT NOT NULL,
    snapshot_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ai_kb_entry_version UNIQUE (entry_id, version_number)
);

ALTER TABLE public.ai_knowledge_bank_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_knowledge_bank_versions ENABLE ROW LEVEL SECURITY;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;

NOTIFY pgrst, 'reload schema';
