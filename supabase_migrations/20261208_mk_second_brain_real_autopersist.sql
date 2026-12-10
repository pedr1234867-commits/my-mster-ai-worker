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
