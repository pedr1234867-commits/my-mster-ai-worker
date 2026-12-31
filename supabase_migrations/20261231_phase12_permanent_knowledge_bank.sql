-- ============================================================================
-- PHASE 12 — ADVANCED PERMANENT KNOWLEDGE BANK
-- Idempotent, Non-Destructive Migration (Preserves all Phase 1-11 tables/data)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PERSISTENT KNOWLEDGE BANK ENTRIES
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

CREATE INDEX IF NOT EXISTS idx_ai_kb_entries_tier_updated
    ON public.ai_knowledge_bank_entries (verification_tier, is_archived, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_kb_entries_category_symbol
    ON public.ai_knowledge_bank_entries (category, symbol, updated_at DESC);

-- ----------------------------------------------------------------------------
-- 2. IMMUTABLE KNOWLEDGE VERSIONING & CHANGE HISTORY
-- ----------------------------------------------------------------------------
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

CREATE INDEX IF NOT EXISTS idx_ai_kb_versions_key_created
    ON public.ai_knowledge_bank_versions (knowledge_key, version_number DESC, created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. STRICT RLS & ANTI-DELETE / ANTI-TRUNCATE PROTECTION
-- ----------------------------------------------------------------------------
ALTER TABLE public.ai_knowledge_bank_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_knowledge_bank_versions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'ai_knowledge_bank_entries'
          AND policyname = 'allow_anon_readonly_ai_knowledge_bank_entries'
    ) THEN
        CREATE POLICY allow_anon_readonly_ai_knowledge_bank_entries
            ON public.ai_knowledge_bank_entries FOR SELECT TO anon, authenticated USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'ai_knowledge_bank_versions'
          AND policyname = 'allow_anon_readonly_ai_knowledge_bank_versions'
    ) THEN
        CREATE POLICY allow_anon_readonly_ai_knowledge_bank_versions
            ON public.ai_knowledge_bank_versions FOR SELECT TO anon, authenticated USING (true);
    END IF;
END $$;

GRANT SELECT ON public.ai_knowledge_bank_entries, public.ai_knowledge_bank_versions TO anon, authenticated;
REVOKE TRUNCATE ON public.ai_knowledge_bank_entries, public.ai_knowledge_bank_versions FROM anon, authenticated;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'guard_protected_memory_delete') THEN
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_guard_delete_ai_kb_entries') THEN
            CREATE TRIGGER trg_guard_delete_ai_kb_entries
                BEFORE DELETE ON public.ai_knowledge_bank_entries
                FOR EACH ROW EXECUTE FUNCTION public.guard_protected_memory_delete();
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_guard_delete_ai_kb_versions') THEN
            CREATE TRIGGER trg_guard_delete_ai_kb_versions
                BEFORE DELETE ON public.ai_knowledge_bank_versions
                FOR EACH ROW EXECUTE FUNCTION public.guard_protected_memory_delete();
        END IF;
    END IF;
END $$;
