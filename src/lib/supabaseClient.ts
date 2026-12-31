import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  canAttemptCircuit,
  recordCircuitFailure,
  recordCircuitSuccess,
  retryWithExponentialBackoff,
} from "@/lib/resilienceEngine";
import {
  ClosedTrade,
  MkMentalityLesson,
  OpenPosition,
  WorkerControlState,
} from "@/types/system";

export const SUPABASE_PUBLIC_URL = (
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://ilbyudipzerxkcdnnllv.supabase.co"
).trim();

export const SUPABASE_PUBLIC_ANON_KEY = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlsYnl1ZGlwemVyeGtjZG5ubGx2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4MDcyMjEsImV4cCI6MjExMjM4MzIyMX0.-tUyNob-EZ5m9bQuFn5UmxplDh2cPrU0g1Obk0gECm0"
).trim();

let browserClient: SupabaseClient | null = null;

function combineSignals(a?: AbortSignal | null, b?: AbortSignal): AbortSignal | undefined {
  if (!a && !b) return undefined;
  if (a && !b) return a;
  if (!a && b) return b;
  if (typeof (AbortSignal as unknown as { any?: (signals: AbortSignal[]) => AbortSignal }).any === "function") {
    return (AbortSignal as unknown as { any: (signals: AbortSignal[]) => AbortSignal }).any([
      a!,
      b!,
    ]);
  }
  return b;
}

export const noStoreFetch: typeof fetch = async (input, init) => {
  const method = (init?.method || "GET").toUpperCase();
  const isIdempotentRead = method === "GET" || method === "HEAD";
  const breakerName = "supabase_http";

  if (isIdempotentRead && !canAttemptCircuit(breakerName)) {
    throw new Error("SUPABASE_CIRCUIT_OPEN_COOLDOWN");
  }

  const executeOnce = async (): Promise<Response> => {
    const timeoutSignal =
      typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(5500)
        : undefined;
    const signal = combineSignals(init?.signal, timeoutSignal);
    const res = await fetch(input, {
      ...init,
      cache: "no-store",
      ...(signal ? { signal } : {}),
    });
    if (isIdempotentRead && (res.status >= 500 || res.status === 429)) {
      throw new Error(`SUPABASE_HTTP_${res.status}`);
    }
    return res;
  };

  try {
    const res = isIdempotentRead
      ? await retryWithExponentialBackoff(() => executeOnce(), {
          maxAttempts: 3,
          baseDelayMs: 220,
          maxDelayMs: 1400,
          shouldRetry: () => !init?.signal?.aborted,
        })
      : await executeOnce();

    if (res.ok || res.status < 500) {
      recordCircuitSuccess(breakerName);
    }
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    recordCircuitFailure(breakerName, msg, {
      failureThreshold: 4,
      baseCooldownMs: 10_000,
      maxCooldownMs: 45_000,
    });
    throw err;
  }
};

export function getBrowserSupabase(): SupabaseClient | null {
  if (!SUPABASE_PUBLIC_URL || !SUPABASE_PUBLIC_ANON_KEY || SUPABASE_PUBLIC_URL.includes("your-project-id")) {
    return null;
  }
  if (!browserClient) {
    browserClient = createClient(SUPABASE_PUBLIC_URL, SUPABASE_PUBLIC_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: noStoreFetch },
    });
  }
  return browserClient;
}

export function normalizeWorkerControl(raw: Record<string, unknown>): WorkerControlState {
  return {
    id: Number(raw.id ?? 1),
    ai_worker_running:
      raw.ai_worker_running === undefined || raw.ai_worker_running === null
        ? true
        : Boolean(raw.ai_worker_running),
    demo_mode_locked: true,
    emergency_close_all: Boolean(raw.emergency_close_all),
    risk_per_trade_pct: Number(raw.risk_per_trade_pct ?? 1.0),
    max_daily_loss_pct: Number(raw.max_daily_loss_pct ?? 5.0),
    circuit_breaker_tripped: Boolean(raw.circuit_breaker_tripped),
    account_login: String(raw.account_login ?? "Exness Demo #475060612"),
    account_server: String(raw.account_server ?? "Exness-MT5Trial15"),
    trade_mode: "ACCOUNT_TRADE_MODE_DEMO",
    balance: Number(raw.balance ?? 0),
    equity: Number(raw.equity ?? 0),
    day_start_equity: Number(raw.day_start_equity ?? 0),
    margin_free: Number(raw.margin_free ?? 0),
    todays_pnl_usd: Number(raw.todays_pnl_usd ?? 0),
    todays_pnl_pct: Number(raw.todays_pnl_pct ?? 0),
    win_rate_pct: Number(raw.win_rate_pct ?? 0),
    mt5_heartbeat_at: (raw.mt5_heartbeat_at as string | null) ?? null,
    ai_last_scan_at: (raw.ai_last_scan_at as string | null) ?? null,
    updated_at: String(raw.updated_at ?? new Date().toISOString()),
  };
}

export function normalizeOpenPosition(raw: Record<string, unknown>): OpenPosition {
  return {
    ticket: Number(raw.ticket ?? 0),
    symbol: String(raw.symbol ?? ""),
    mt5_symbol: String(raw.mt5_symbol ?? raw.symbol ?? ""),
    side: raw.side === "SELL" ? "SELL" : "BUY",
    volume: Number(raw.volume ?? 0),
    open_price: Number(raw.open_price ?? 0),
    current_price: Number(raw.current_price ?? 0),
    stop_loss: Number(raw.stop_loss ?? 0),
    take_profit: Number(raw.take_profit ?? 0),
    profit_usd: Number(raw.profit_usd ?? 0),
    swap_usd: Number(raw.swap_usd ?? 0),
    magic_number: Number(raw.magic_number ?? 202605),
    comment: String(raw.comment ?? ""),
    strategy_used: raw.strategy_used ? String(raw.strategy_used) : undefined,
    opened_at: String(raw.opened_at ?? new Date().toISOString()),
    synced_at: String(raw.synced_at ?? new Date().toISOString()),
  };
}

export function normalizeClosedTrade(raw: Record<string, unknown>): ClosedTrade {
  return {
    ticket: Number(raw.ticket ?? 0),
    symbol: String(raw.symbol ?? ""),
    side: raw.side === "SELL" ? "SELL" : "BUY",
    volume: Number(raw.volume ?? 0),
    entry_price: Number(raw.entry_price ?? 0),
    close_price: Number(raw.close_price ?? 0),
    stop_loss: raw.stop_loss !== null && raw.stop_loss !== undefined ? Number(raw.stop_loss) : null,
    take_profit: raw.take_profit !== null && raw.take_profit !== undefined ? Number(raw.take_profit) : null,
    pnl_usd: Number(raw.pnl_usd ?? 0),
    pnl_pct: Number(raw.pnl_pct ?? 0),
    result: raw.result === "WIN" ? "WIN" : raw.result === "LOSS" ? "LOSS" : "BREAKEVEN",
    strategy_used: raw.strategy_used ? String(raw.strategy_used) : undefined,
    close_reason: String(raw.close_reason ?? "TP/SL"),
    opened_at: String(raw.opened_at ?? new Date().toISOString()),
    closed_at: String(raw.closed_at ?? new Date().toISOString()),
  };
}

export function normalizeMkLesson(raw: Record<string, unknown>): MkMentalityLesson {
  return {
    id: String(raw.id ?? ""),
    trade_id: Number(raw.trade_id ?? 0),
    symbol: String(raw.symbol ?? ""),
    side: raw.side === "SELL" ? "SELL" : "BUY",
    strategy_used: String(raw.strategy_used ?? "Multi-Timeframe Confluence (H1 + M15)"),
    result: raw.result === "WIN" ? "WIN" : "LOSS",
    pnl: Number(raw.pnl ?? 0),
    reason_why: String(raw.reason_why ?? ""),
    future_rule: String(raw.future_rule ?? ""),
    mistake_signature: String(raw.mistake_signature ?? ""),
    is_active_rule: Boolean(raw.is_active_rule),
    created_at: String(raw.created_at ?? new Date().toISOString()),
  };
}

export async function fetchLiveCoreFromSupabaseClient(): Promise<{
  control: WorkerControlState;
  openPositions: OpenPosition[];
  tradeHistory: ClosedTrade[];
  mkLessons: MkMentalityLesson[];
} | null> {
  const sb = getBrowserSupabase();
  if (!sb) return null;

  try {
    const [ctrlRes, posRes, histRes, mkRes] = await Promise.all([
      sb.from("worker_control").select("*").eq("id", 1).single(),
      sb.from("open_positions").select("*").order("opened_at", { ascending: false }),
      sb.from("trade_history").select("*").order("closed_at", { ascending: false }).limit(250),
      sb.from("mk_mentality_lessons").select("*").order("created_at", { ascending: false }).limit(200),
    ]);

    if (ctrlRes.error || !ctrlRes.data) return null;

    return {
      control: normalizeWorkerControl(ctrlRes.data as Record<string, unknown>),
      openPositions: ((posRes.data || []) as Record<string, unknown>[]).map(normalizeOpenPosition),
      tradeHistory: ((histRes.data || []) as Record<string, unknown>[]).map(normalizeClosedTrade),
      mkLessons: ((mkRes.data || []) as Record<string, unknown>[]).map(normalizeMkLesson),
    };
  } catch {
    return null;
  }
}
