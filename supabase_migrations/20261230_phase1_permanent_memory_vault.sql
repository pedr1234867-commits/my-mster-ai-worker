-- ============================================================================
-- PHASE 1 — PERMANENT AI MEMORY, EXPERIENCE LEDGER & DATA PROTECTION VAULT
-- Idempotent, Non-Destructive Migration (Preserves all existing real data)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. RECOVERABLE MEMORY & DATABASE BACKUPS (Versioned Checkpointed Snapshots)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_memory_backups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    backup_label TEXT NOT NULL,
    backup_type TEXT NOT NULL DEFAULT 'AUTO_SNAPSHOT'
        CHECK (backup_type IN ('AUTO_SNAPSHOT', 'MANUAL_EXPORT', 'PRE_MIGRATION_GUARD', 'RECOVERY_CHECKPOINT')),
    source_environment TEXT NOT NULL DEFAULT 'EXNESS_DEMO_VAULT',
    checksum_sha256 TEXT NOT NULL,
    counts JSONB NOT NULL DEFAULT '{}'::jsonb,
    payload JSONB NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT DEFAULT '',
    created_by TEXT NOT NULL DEFAULT 'SYSTEM_PHASE1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_memory_backups_created
    ON public.ai_memory_backups (created_at DESC);

-- Capture an immediate PRE_MIGRATION_GUARD snapshot before backfill (idempotent)
INSERT INTO public.ai_memory_backups (
    backup_label,
    backup_type,
    source_environment,
    checksum_sha256,
    counts,
    payload,
    verified,
    notes,
    created_by
)
SELECT
    'phase1_pre_migration_guard_20261230',
    'PRE_MIGRATION_GUARD',
    'EXNESS_DEMO_VAULT',
    encode(extensions.digest(snapshot_payload::text, 'sha256'), 'hex'),
    jsonb_build_object(
        'trade_history', (SELECT count(*) FROM public.trade_history),
        'mk_mentality_lessons', (SELECT count(*) FROM public.mk_mentality_lessons),
        'mk_trading_journal', (SELECT count(*) FROM public.mk_trading_journal),
        'worker_control', (SELECT count(*) FROM public.worker_control),
        'automation_tasks', (SELECT count(*) FROM public.automation_tasks),
        'ai_brain_system_settings', (SELECT count(*) FROM public.ai_brain_system_settings),
        'ai_brain_model_configs', (SELECT count(*) FROM public.ai_brain_model_configs)
    ),
    snapshot_payload,
    TRUE,
    'Pre-Phase-1 recoverable snapshot taken before permanent memory backfill.',
    'PHASE1_MIGRATION'
FROM (
    SELECT jsonb_build_object(
        'captured_at', NOW(),
        'worker_control', COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM public.worker_control t), '[]'::jsonb),
        'trade_history', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.closed_at ASC) FROM public.trade_history t), '[]'::jsonb),
        'mk_mentality_lessons', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at ASC) FROM public.mk_mentality_lessons t), '[]'::jsonb),
        'mk_trading_journal', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at ASC) FROM public.mk_trading_journal t), '[]'::jsonb),
        'automation_tasks', COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM public.automation_tasks t), '[]'::jsonb),
        'ai_brain_system_settings', COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM public.ai_brain_system_settings t), '[]'::jsonb),
        'ai_brain_model_configs', COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM public.ai_brain_model_configs t), '[]'::jsonb)
    ) AS snapshot_payload
) s
WHERE NOT EXISTS (
    SELECT 1 FROM public.ai_memory_backups WHERE backup_label = 'phase1_pre_migration_guard_20261230'
);

-- ----------------------------------------------------------------------------
-- 2. PERSISTENT SHORT-TERM MEMORY (Working Memory Across Restarts)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_memory_short_term (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    memory_key TEXT UNIQUE NOT NULL,
    agent_module TEXT NOT NULL DEFAULT 'MEMORY_AI'
        CHECK (agent_module IN ('MASTER_AI_BRAIN', 'MEMORY_AI', 'CRITIC_AI', 'RESEARCH_AI', 'LEARNING_AI', 'AI_COUNCIL', 'MT5_EXECUTOR')),
    symbol TEXT,
    session_tag TEXT,
    summary TEXT NOT NULL,
    content JSONB NOT NULL DEFAULT '{}'::jsonb,
    importance INTEGER NOT NULL DEFAULT 5 CHECK (importance BETWEEN 1 AND 10),
    expires_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_memory_short_term_module_updated
    ON public.ai_memory_short_term (agent_module, updated_at DESC);

-- ----------------------------------------------------------------------------
-- 3. PERSISTENT LONG-TERM MEMORY (Durable Rules, Insights & Regimes)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_memory_long_term (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    memory_key TEXT UNIQUE NOT NULL,
    agent_module TEXT NOT NULL DEFAULT 'LEARNING_AI'
        CHECK (agent_module IN ('MASTER_AI_BRAIN', 'MEMORY_AI', 'CRITIC_AI', 'RESEARCH_AI', 'LEARNING_AI', 'AI_COUNCIL', 'MT5_EXECUTOR')),
    category TEXT NOT NULL
        CHECK (category IN ('LOSS_RULE', 'WIN_PLAYBOOK', 'MARKET_REGIME', 'STRATEGY_PROFILE', 'SYSTEM_CONFIG', 'HISTORICAL_FACT')),
    symbol TEXT,
    timeframe TEXT,
    session_tag TEXT,
    strategy_name TEXT,
    title TEXT NOT NULL,
    rule_or_insight TEXT NOT NULL,
    evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
    confidence_score NUMERIC(5,2) NOT NULL DEFAULT 75.00,
    times_observed INTEGER NOT NULL DEFAULT 1,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    source_lesson_id UUID,
    checksum_sha256 TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_memory_long_term_lookup
    ON public.ai_memory_long_term (is_active, category, symbol, updated_at DESC);

-- ----------------------------------------------------------------------------
-- 4. TRADE EXPERIENCE LEDGER (Reasoning, Market Conditions, Strategy, Outcome)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_memory_experiences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trade_ticket BIGINT UNIQUE NOT NULL,
    position_id BIGINT,
    symbol TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
    timeframe TEXT NOT NULL DEFAULT '15m',
    session_tag TEXT NOT NULL,
    strategy_name TEXT NOT NULL,
    strategy_version TEXT NOT NULL DEFAULT 'v1-8strat-confluence',
    entry_price NUMERIC(16,5) NOT NULL,
    close_price NUMERIC(16,5) NOT NULL,
    stop_loss NUMERIC(16,5),
    take_profit NUMERIC(16,5),
    volume NUMERIC(10,2) NOT NULL,
    pnl_usd NUMERIC(14,2) NOT NULL,
    pnl_pct NUMERIC(6,2) NOT NULL DEFAULT 0.00,
    outcome TEXT NOT NULL CHECK (outcome IN ('WIN', 'LOSS', 'BREAKEVEN')),
    original_reasoning TEXT,
    market_conditions JSONB NOT NULL DEFAULT '{}'::jsonb,
    observations JSONB NOT NULL DEFAULT '{}'::jsonb,
    recorded_by TEXT NOT NULL DEFAULT 'MEMORY_AI',
    content_sha256 TEXT NOT NULL,
    opened_at TIMESTAMPTZ NOT NULL,
    closed_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_memory_experiences_lookup
    ON public.ai_memory_experiences (symbol, outcome, strategy_name, closed_at DESC);

-- ----------------------------------------------------------------------------
-- 5. STRICT RLS & DATABASE INTEGRITY GUARDS (Prevent Accidental Deletion/Tamper)
-- ----------------------------------------------------------------------------
ALTER TABLE public.ai_memory_backups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_memory_short_term ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_memory_long_term ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_memory_experiences ENABLE ROW LEVEL SECURITY;

-- Read-only telemetry SELECT for non-secret memory tables (writes remain strictly service_role only; backups stay completely private)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ai_memory_short_term' AND policyname = 'allow_anon_readonly_ai_memory_short_term'
    ) THEN
        CREATE POLICY allow_anon_readonly_ai_memory_short_term
            ON public.ai_memory_short_term FOR SELECT TO anon, authenticated USING (true);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ai_memory_long_term' AND policyname = 'allow_anon_readonly_ai_memory_long_term'
    ) THEN
        CREATE POLICY allow_anon_readonly_ai_memory_long_term
            ON public.ai_memory_long_term FOR SELECT TO anon, authenticated USING (true);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ai_memory_experiences' AND policyname = 'allow_anon_readonly_ai_memory_experiences'
    ) THEN
        CREATE POLICY allow_anon_readonly_ai_memory_experiences
            ON public.ai_memory_experiences FOR SELECT TO anon, authenticated USING (true);
    END IF;
END $$;

GRANT SELECT ON public.ai_memory_experiences, public.ai_memory_long_term, public.ai_memory_short_term TO anon, authenticated;
REVOKE TRUNCATE ON public.trade_history, public.mk_mentality_lessons, public.ai_memory_backups, public.ai_memory_experiences, public.ai_memory_long_term, public.ai_memory_short_term FROM anon, authenticated;

-- Protect critical historical tables against accidental DELETE / TRUNCATE
CREATE OR REPLACE FUNCTION public.guard_protected_memory_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF current_setting('app.allow_admin_archive_cleanup', true) = 'true' THEN
        RETURN OLD;
    END IF;
    RAISE EXCEPTION 'DATA_PROTECTION_BLOCK: Direct DELETE on protected table % is prohibited.', TG_TABLE_NAME;
END;
$$;

-- Protect immutable historical backup payloads and experience core fields from corruption
CREATE OR REPLACE FUNCTION public.guard_backup_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.checksum_sha256 IS DISTINCT FROM NEW.checksum_sha256
       OR OLD.payload IS DISTINCT FROM NEW.payload THEN
        RAISE EXCEPTION 'DATA_PROTECTION_BLOCK: Existing ai_memory_backups payload/checksum is immutable.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_delete_trade_history ON public.trade_history;
CREATE TRIGGER trg_protect_delete_trade_history
    BEFORE DELETE ON public.trade_history
    FOR EACH ROW EXECUTE FUNCTION public.guard_protected_memory_delete();

DROP TRIGGER IF EXISTS trg_protect_delete_mk_mentality_lessons ON public.mk_mentality_lessons;
CREATE TRIGGER trg_protect_delete_mk_mentality_lessons
    BEFORE DELETE ON public.mk_mentality_lessons
    FOR EACH ROW EXECUTE FUNCTION public.guard_protected_memory_delete();

DROP TRIGGER IF EXISTS trg_protect_delete_ai_memory_backups ON public.ai_memory_backups;
CREATE TRIGGER trg_protect_delete_ai_memory_backups
    BEFORE DELETE ON public.ai_memory_backups
    FOR EACH ROW EXECUTE FUNCTION public.guard_protected_memory_delete();

DROP TRIGGER IF EXISTS trg_protect_delete_ai_memory_experiences ON public.ai_memory_experiences;
CREATE TRIGGER trg_protect_delete_ai_memory_experiences
    BEFORE DELETE ON public.ai_memory_experiences
    FOR EACH ROW EXECUTE FUNCTION public.guard_protected_memory_delete();

DROP TRIGGER IF EXISTS trg_protect_update_ai_memory_backups ON public.ai_memory_backups;
CREATE TRIGGER trg_protect_update_ai_memory_backups
    BEFORE UPDATE ON public.ai_memory_backups
    FOR EACH ROW EXECUTE FUNCTION public.guard_backup_immutable();

-- ----------------------------------------------------------------------------
-- 6. IDEMPOTENT HISTORICAL BACKFILL FROM REAL EXISTING RECORDS (NO FAKE DATA)
-- ----------------------------------------------------------------------------
-- Backfill all existing closed trades into ai_memory_experiences, linking
-- mk_mentality_lessons, mk_trading_journal, and any matching signal row.
INSERT INTO public.ai_memory_experiences (
    trade_ticket,
    position_id,
    symbol,
    side,
    timeframe,
    session_tag,
    strategy_name,
    strategy_version,
    entry_price,
    close_price,
    stop_loss,
    take_profit,
    volume,
    pnl_usd,
    pnl_pct,
    outcome,
    original_reasoning,
    market_conditions,
    observations,
    recorded_by,
    content_sha256,
    opened_at,
    closed_at
)
SELECT
    th.ticket AS trade_ticket,
    th.position_id,
    th.symbol,
    th.side,
    CASE
        WHEN lower(coalesce(th.close_reason, '')) ~ '(^|[^0-9a-z])(1h|h1)($|[^0-9a-z])' THEN '1h'
        WHEN lower(coalesce(th.close_reason, '')) ~ '(^|[^0-9a-z])(5m|m5)($|[^0-9a-z])' THEN '5m'
        ELSE '15m'
    END AS timeframe,
    CASE
        WHEN EXTRACT(HOUR FROM th.opened_at AT TIME ZONE 'UTC') BETWEEN 7 AND 11 THEN 'LONDON_OPEN'
        WHEN EXTRACT(HOUR FROM th.opened_at AT TIME ZONE 'UTC') BETWEEN 12 AND 16 THEN 'NY_OVERLAP'
        WHEN EXTRACT(HOUR FROM th.opened_at AT TIME ZONE 'UTC') BETWEEN 17 AND 20 THEN 'NY_LATE'
        WHEN EXTRACT(HOUR FROM th.opened_at AT TIME ZONE 'UTC') >= 21
          OR EXTRACT(HOUR FROM th.opened_at AT TIME ZONE 'UTC') <= 1 THEN 'ROLLOVER_DEAD_ZONE'
        ELSE 'ASIAN_SESSION'
    END AS session_tag,
    COALESCE(NULLIF(th.strategy_used, ''), 'Multi-Timeframe Confluence (H1 + M15 + M5)') AS strategy_name,
    'v1-8strat-confluence' AS strategy_version,
    th.entry_price,
    th.close_price,
    th.stop_loss,
    th.take_profit,
    th.volume,
    th.pnl_usd,
    th.pnl_pct,
    th.result AS outcome,
    COALESCE(sig.rationale, NULLIF(mj.why_taken, '')) AS original_reasoning,
    CASE
        WHEN sig.id IS NOT NULL THEN jsonb_build_object(
            'observation_status', 'SIGNAL_MATCHED',
            'signal_id', sig.id,
            'rsi_14', sig.rsi_14,
            'atr_value', sig.atr_value,
            'ema_20', sig.ema_20,
            'ema_50', sig.ema_50,
            'ema_200', sig.ema_200,
            'confidence_score', sig.confidence_score,
            'confluence_count', sig.confluence_count
        )
        ELSE jsonb_build_object(
            'observation_status', 'TRADE_AND_LESSON_ONLY',
            'missing_fields', jsonb_build_array('linked_signal_indicators')
        )
    END AS market_conditions,
    jsonb_build_object(
        'close_reason', th.close_reason,
        'lesson_id', ml.id,
        'lesson_signature', ml.mistake_signature,
        'lesson_reason_why', ml.reason_why,
        'lesson_future_rule', ml.future_rule,
        'journal_rule_compliance', mj.rule_compliance,
        'source_verified', true
    ) AS observations,
    'MEMORY_AI' AS recorded_by,
    encode(
        extensions.digest(
            format('%s|%s|%s|%s|%s|%s', th.ticket, th.symbol, th.side, th.entry_price, th.close_price, th.pnl_usd),
            'sha256'
        ),
        'hex'
    ) AS content_sha256,
    th.opened_at,
    th.closed_at
FROM public.trade_history th
LEFT JOIN LATERAL (
    SELECT m.id, m.mistake_signature, m.reason_why, m.future_rule
    FROM public.mk_mentality_lessons m
    WHERE m.trade_id = th.ticket
    ORDER BY m.created_at DESC
    LIMIT 1
) ml ON TRUE
LEFT JOIN LATERAL (
    SELECT j.why_taken, j.rule_compliance, j.ai_lesson
    FROM public.mk_trading_journal j
    WHERE j.ticket = th.ticket OR (th.position_id IS NOT NULL AND j.position_id = th.position_id)
    ORDER BY j.updated_at DESC NULLS LAST, j.created_at DESC
    LIMIT 1
) mj ON TRUE
LEFT JOIN LATERAL (
    SELECT s.id, s.rationale, s.rsi_14, s.atr_value, s.ema_20, s.ema_50, s.ema_200, s.confidence_score, s.confluence_count
    FROM public.signals s
    WHERE s.mt5_ticket = th.ticket
       OR (
           s.symbol = th.symbol
           AND s.direction = th.side
           AND s.created_at BETWEEN th.opened_at - INTERVAL '10 minutes' AND th.opened_at + INTERVAL '2 minutes'
       )
    ORDER BY (s.mt5_ticket = th.ticket) DESC, ABS(EXTRACT(EPOCH FROM (s.created_at - th.opened_at))) ASC
    LIMIT 1
) sig ON TRUE
ON CONFLICT (trade_ticket) DO NOTHING;

-- Backfill all existing mk_mentality_lessons into ai_memory_long_term
INSERT INTO public.ai_memory_long_term (
    memory_key,
    agent_module,
    category,
    symbol,
    timeframe,
    session_tag,
    strategy_name,
    title,
    rule_or_insight,
    evidence,
    confidence_score,
    times_observed,
    is_active,
    source_lesson_id,
    checksum_sha256
)
SELECT
    format('lesson:%s', ml.trade_id) AS memory_key,
    'LEARNING_AI' AS agent_module,
    CASE WHEN ml.result = 'WIN' THEN 'WIN_PLAYBOOK' ELSE 'LOSS_RULE' END AS category,
    ml.symbol,
    CASE
        WHEN lower(coalesce(ml.mistake_signature, '')) ~ '(^|[^0-9a-z])(1h|h1)($|[^0-9a-z])' THEN '1h'
        WHEN lower(coalesce(ml.mistake_signature, '')) ~ '(^|[^0-9a-z])(5m|m5)($|[^0-9a-z])' THEN '5m'
        ELSE '15m'
    END AS timeframe,
    CASE
        WHEN ml.mistake_signature LIKE '%LONDON_OPEN%' THEN 'LONDON_OPEN'
        WHEN ml.mistake_signature LIKE '%NY_OVERLAP%' THEN 'NY_OVERLAP'
        WHEN ml.mistake_signature LIKE '%NY_LATE%' THEN 'NY_LATE'
        WHEN ml.mistake_signature LIKE '%ROLLOVER_DEAD_ZONE%' OR ml.mistake_signature LIKE '%DEAD_ZONE%' THEN 'ROLLOVER_DEAD_ZONE'
        WHEN ml.mistake_signature LIKE '%ASIAN_SESSION%' THEN 'ASIAN_SESSION'
        ELSE 'UNSPECIFIED_SESSION'
    END AS session_tag,
    ml.strategy_used AS strategy_name,
    format('%s %s (%s) — %s', ml.symbol, ml.side, ml.result, ml.mistake_signature) AS title,
    ml.future_rule AS rule_or_insight,
    jsonb_build_object(
        'trade_id', ml.trade_id,
        'pnl', ml.pnl,
        'reason_why', ml.reason_why,
        'mistake_signature', ml.mistake_signature
    ) AS evidence,
    CASE WHEN ml.result = 'WIN' THEN 82.00 ELSE 85.00 END AS confidence_score,
    1 AS times_observed,
    ml.is_active_rule AS is_active,
    ml.id AS source_lesson_id,
    encode(
        extensions.digest(
            format('%s|%s|%s|%s', ml.trade_id, ml.result, ml.mistake_signature, ml.future_rule),
            'sha256'
        ),
        'hex'
    ) AS checksum_sha256
FROM public.mk_mentality_lessons ml
ON CONFLICT (memory_key) DO NOTHING;

-- Seed initial persistent short-term working memory checkpoint from real worker_control
INSERT INTO public.ai_memory_short_term (
    memory_key,
    agent_module,
    symbol,
    session_tag,
    summary,
    content,
    importance
)
SELECT
    'system:phase1_baseline_state' AS memory_key,
    'MEMORY_AI' AS agent_module,
    NULL AS symbol,
    'SYSTEM' AS session_tag,
    format(
        'Phase 1 Permanent Memory initialized. Verified %s closed demo trades (%s wins, %s losses) and %s lessons.',
        (SELECT count(*) FROM public.trade_history),
        (SELECT count(*) FROM public.trade_history WHERE result = 'WIN'),
        (SELECT count(*) FROM public.trade_history WHERE result = 'LOSS'),
        (SELECT count(*) FROM public.mk_mentality_lessons)
    ) AS summary,
    jsonb_build_object(
        'account_login', wc.account_login,
        'account_server', wc.account_server,
        'trade_mode', wc.trade_mode,
        'balance', wc.balance,
        'equity', wc.equity,
        'win_rate_pct', wc.win_rate_pct,
        'trade_history_count', (SELECT count(*) FROM public.trade_history),
        'mk_lessons_count', (SELECT count(*) FROM public.mk_mentality_lessons)
    ) AS content,
    10 AS importance
FROM public.worker_control wc
WHERE wc.id = 1
ON CONFLICT (memory_key) DO UPDATE SET
    summary = EXCLUDED.summary,
    content = EXCLUDED.content,
    updated_at = NOW();

-- Capture a post-backfill RECOVERY_CHECKPOINT backup including permanent AI memory tables
INSERT INTO public.ai_memory_backups (
    backup_label,
    backup_type,
    source_environment,
    checksum_sha256,
    counts,
    payload,
    verified,
    notes,
    created_by
)
SELECT
    'phase1_recovery_checkpoint_20261230',
    'RECOVERY_CHECKPOINT',
    'EXNESS_DEMO_VAULT',
    encode(extensions.digest(snapshot_payload::text, 'sha256'), 'hex'),
    jsonb_build_object(
        'trade_history', (SELECT count(*) FROM public.trade_history),
        'mk_mentality_lessons', (SELECT count(*) FROM public.mk_mentality_lessons),
        'mk_trading_journal', (SELECT count(*) FROM public.mk_trading_journal),
        'worker_control', (SELECT count(*) FROM public.worker_control),
        'ai_memory_experiences', (SELECT count(*) FROM public.ai_memory_experiences),
        'ai_memory_long_term', (SELECT count(*) FROM public.ai_memory_long_term),
        'ai_memory_short_term', (SELECT count(*) FROM public.ai_memory_short_term)
    ),
    snapshot_payload,
    TRUE,
    'Post-Phase-1 verified recovery checkpoint containing trade history, lessons, journal, settings, experiences, and permanent AI memory.',
    'PHASE1_MIGRATION'
FROM (
    SELECT jsonb_build_object(
        'captured_at', NOW(),
        'worker_control', COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM public.worker_control t), '[]'::jsonb),
        'trade_history', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.closed_at ASC) FROM public.trade_history t), '[]'::jsonb),
        'mk_mentality_lessons', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at ASC) FROM public.mk_mentality_lessons t), '[]'::jsonb),
        'mk_trading_journal', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at ASC) FROM public.mk_trading_journal t), '[]'::jsonb),
        'automation_tasks', COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM public.automation_tasks t), '[]'::jsonb),
        'ai_brain_system_settings', COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM public.ai_brain_system_settings t), '[]'::jsonb),
        'ai_brain_model_configs', COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM public.ai_brain_model_configs t), '[]'::jsonb),
        'ai_memory_experiences', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.closed_at ASC) FROM public.ai_memory_experiences t), '[]'::jsonb),
        'ai_memory_long_term', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at ASC) FROM public.ai_memory_long_term t), '[]'::jsonb),
        'ai_memory_short_term', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at ASC) FROM public.ai_memory_short_term t), '[]'::jsonb)
    ) AS snapshot_payload
) s
WHERE NOT EXISTS (
    SELECT 1 FROM public.ai_memory_backups WHERE backup_label = 'phase1_recovery_checkpoint_20261230'
);

NOTIFY pgrst, 'reload schema';
