import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import crypto from "crypto";
import {
  AISignal,
  AutomationTask,
  ClosedTrade,
  DashboardSnapshot,
  MkMentalityLesson,
  OpenPosition,
  WorkerControlState,
  WorkerLog,
} from "@/types/system";
import {
  buildLessonFromClosedTrade,
  hydrateInitialMemoryLessons,
} from "@/lib/mkMentality";
import { computeStrategyLeaderboard, STRATEGY_CODE_TO_NAME } from "@/lib/marketAnalysis";

/**
 * Strict Server-Side Supabase Client Factory.
 * NEVER exposes SUPABASE_SERVICE_ROLE_KEY or SUPABASE_URL to client bundles.
 */
let cachedSupabase: SupabaseClient | null = null;
const APPROVED_MT5_LOGIN = "475060612";
const APPROVED_MT5_SERVER = "Exness-MT5Trial15";

export function getServerSupabase(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key || url.includes("your-project-id")) {
    return null;
  }
  if (!cachedSupabase) {
    cachedSupabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedSupabase;
}

// ============================================================================
// High-Fidelity Server-Only In-Memory Store (Used when Supabase env not yet wired)
// Persists across Next.js hot reloads via globalThis on the Node server.
// ============================================================================
interface MemoryVault {
  control: WorkerControlState;
  openPositions: OpenPosition[];
  tradeHistory: ClosedTrade[];
  signals: AISignal[];
  tasks: AutomationTask[];
  logs: WorkerLog[];
  mkLessons: MkMentalityLesson[];
}

declare global {
  // eslint-disable-next-line no-var
  var __EXNESS_PRIVATE_VAULT__: MemoryVault | undefined;
}

function createInitialMemoryVault(): MemoryVault {
  const now = new Date();
  const minAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();

  return {
    control: {
      id: 1,
      ai_worker_running: true,
      demo_mode_locked: true,
      emergency_close_all: false,
      risk_per_trade_pct: 1.0,
      max_daily_loss_pct: 5.0,
      circuit_breaker_tripped: false,
      account_login: `${APPROVED_MT5_SERVER} #${APPROVED_MT5_LOGIN}`,
      account_server: APPROVED_MT5_SERVER,
      trade_mode: "ACCOUNT_TRADE_MODE_DEMO",
      balance: 10482.5,
      equity: 10619.9,
      day_start_equity: 10390.0,
      margin_free: 9842.15,
      todays_pnl_usd: 229.9,
      todays_pnl_pct: 2.21,
      win_rate_pct: 71.4,
      mt5_heartbeat_at: minAgo(0.05),
      ai_last_scan_at: minAgo(0.4),
      updated_at: now.toISOString(),
    },
    openPositions: [
      {
        ticket: 88492011,
        symbol: "XAUUSD",
        mt5_symbol: "XAUUSDm",
        side: "BUY",
        volume: 0.18,
        open_price: 2654.2,
        current_price: 2661.05,
        stop_loss: 2648.4,
        take_profit: 2665.8,
        profit_usd: 123.3,
        swap_usd: 0.0,
        magic_number: 202605,
        comment: "AI_15m_88",
        opened_at: minAgo(47),
        synced_at: now.toISOString(),
      },
      {
        ticket: 88492049,
        symbol: "EURUSD",
        mt5_symbol: "EURUSDm",
        side: "SELL",
        volume: 0.45,
        open_price: 1.0584,
        current_price: 1.0571,
        stop_loss: 1.0604,
        take_profit: 1.0544,
        profit_usd: 58.5,
        swap_usd: 0.0,
        magic_number: 202605,
        comment: "AI_1h_82",
        opened_at: minAgo(92),
        synced_at: now.toISOString(),
      },
      {
        ticket: 88492077,
        symbol: "BTCUSD",
        mt5_symbol: "BTCUSDm",
        side: "BUY",
        volume: 0.08,
        open_price: 98420.0,
        current_price: 98365.0,
        stop_loss: 97680.0,
        take_profit: 99900.0,
        profit_usd: -44.4,
        swap_usd: 0.0,
        magic_number: 202605,
        comment: "AI_15m_79",
        opened_at: minAgo(18),
        synced_at: now.toISOString(),
      },
    ],
    tradeHistory: [
      {
        ticket: 88491802,
        symbol: "XAUUSD",
        side: "BUY",
        volume: 0.2,
        entry_price: 2639.5,
        close_price: 2651.1,
        stop_loss: 2633.7,
        take_profit: 2651.1,
        pnl_usd: 232.0,
        pnl_pct: 2.26,
        result: "WIN",
        strategy_used: "SMC Liquidity Sweep & FVG",
        close_reason: "SMC_FVG | TP Hit (1:2 RR)",
        opened_at: minAgo(280),
        closed_at: minAgo(195),
      },
      {
        ticket: 88491744,
        symbol: "GBPUSD",
        side: "SELL",
        volume: 0.4,
        entry_price: 1.2742,
        close_price: 1.2764,
        stop_loss: 1.2764,
        take_profit: 1.2698,
        pnl_usd: -88.0,
        pnl_pct: -0.85,
        result: "LOSS",
        strategy_used: "EMA 20/50/200 + RSI Trend Pullback",
        close_reason: "EMA_RSI | SL Protected (1% Risk)",
        opened_at: minAgo(410),
        closed_at: minAgo(355),
      },
      {
        ticket: 88491619,
        symbol: "BTCUSD",
        side: "BUY",
        volume: 0.1,
        entry_price: 96850.0,
        close_price: 98310.0,
        stop_loss: 96120.0,
        take_profit: 98310.0,
        pnl_usd: 146.0,
        pnl_pct: 1.43,
        result: "WIN",
        strategy_used: "ICT London/NY Killzone Breakout",
        close_reason: "ICT_KILL | TP Hit (1:2 RR)",
        opened_at: minAgo(620),
        closed_at: minAgo(490),
      },
      {
        ticket: 88491503,
        symbol: "EURUSD",
        side: "BUY",
        volume: 0.5,
        entry_price: 1.0532,
        close_price: 1.0568,
        stop_loss: 1.0514,
        take_profit: 1.0568,
        pnl_usd: 180.0,
        pnl_pct: 1.78,
        result: "WIN",
        strategy_used: "Unknown strategy (legacy record)",
        close_reason: "MTF_3TF | TP Hit (1:2 RR)",
        opened_at: minAgo(2880),
        closed_at: minAgo(2640),
      },
      {
        ticket: 88491410,
        symbol: "XAUUSD",
        side: "SELL",
        volume: 0.16,
        entry_price: 2648.0,
        close_price: 2653.9,
        stop_loss: 2653.9,
        take_profit: 2636.2,
        pnl_usd: -94.4,
        pnl_pct: -0.92,
        result: "LOSS",
        strategy_used: "Bollinger + ATR Volatility Breakout",
        close_reason: "BB_ATR | SL Protected (1% Risk)",
        opened_at: minAgo(5900),
        closed_at: minAgo(5780),
      },
      {
        ticket: 88491288,
        symbol: "GBPUSD",
        side: "BUY",
        volume: 0.38,
        entry_price: 1.2688,
        close_price: 1.2736,
        stop_loss: 1.2664,
        take_profit: 1.2736,
        pnl_usd: 182.4,
        pnl_pct: 1.81,
        result: "WIN",
        strategy_used: "Fibonacci 0.618-0.786 Golden Zone",
        close_reason: "FIB_GOLD | TP Hit (1:2 RR)",
        opened_at: minAgo(12960),
        closed_at: minAgo(12790),
      },
      {
        ticket: 88491105,
        symbol: "XAUUSD",
        side: "BUY",
        volume: 0.15,
        entry_price: 2628.4,
        close_price: 2639.2,
        stop_loss: 2623.0,
        take_profit: 2639.2,
        pnl_usd: 162.0,
        pnl_pct: 1.62,
        result: "WIN",
        strategy_used: "Supply & Demand Zone Rejection",
        close_reason: "SD_ZONE | TP Hit (1:2 RR)",
        opened_at: minAgo(21600),
        closed_at: minAgo(21400),
      },
      {
        ticket: 88491042,
        symbol: "EURUSD",
        side: "SELL",
        volume: 0.42,
        entry_price: 1.0612,
        close_price: 1.0574,
        stop_loss: 1.0631,
        take_profit: 1.0574,
        pnl_usd: 159.6,
        pnl_pct: 1.58,
        result: "WIN",
        strategy_used: "MACD + Momentum Divergence Sniper",
        close_reason: "MACD_DIV | TP Hit (1:2 RR)",
        opened_at: minAgo(28400),
        closed_at: minAgo(28120),
      },
    ],
    signals: [],
    tasks: [
      {
        id: "task-briefing-london-ny",
        title: "London & NY Session Gold + FX AI Market Briefing",
        category: "MARKET_BRIEFING",
        schedule_cron: "0 7,13 * * 1-5",
        target_channel: "Command Feed + Private Webhook",
        webhook_url: null,
        payload_config: { symbols: ["XAUUSD", "EURUSD", "GBPUSD", "BTCUSD"], timeframes: ["15m", "1h"] },
        enabled: true,
        last_run_at: minAgo(35),
        last_status: "SUCCESS",
        last_output:
          "London/NY Macro Brief: XAUUSD bullish above EMA200 ($2,641) with 15m RSI pullback recovery; EURUSD bearish below 1h EMA50.",
        run_count: 18,
        created_at: minAgo(4320),
      },
      {
        id: "task-gold-volatility-alert",
        title: "XAUUSD Key Liquidity Sweep & ATR Spike Alert",
        category: "PRICE_ALERT",
        schedule_cron: "*/5 * * * *",
        target_channel: "Instant Owner Alert",
        webhook_url: null,
        payload_config: { symbol: "XAUUSD", atrMultiplierAlert: 1.6 },
        enabled: true,
        last_run_at: minAgo(5),
        last_status: "SUCCESS",
        last_output: "Monitored XAUUSDm spread & 14-ATR ($3.85): normal institutional liquidity, Demo lock verified.",
        run_count: 142,
        created_at: minAgo(4320),
      },
      {
        id: "task-ecommerce-research-webhook",
        title: "E-Commerce & Macro Commodity Margin Research Webhook",
        category: "ECOMMERCE_WEBHOOK",
        schedule_cron: "0 */6 * * *",
        target_channel: "Encrypted Webhook Dispatch",
        webhook_url: "https://hooks.private-owner.example/ecom-intel",
        payload_config: { trackFXImpact: ["EURUSD", "GBPUSD"], reportFormat: "JSON_SUMMARY" },
        enabled: true,
        last_run_at: minAgo(110),
        last_status: "SUCCESS",
        last_output:
          "Compiled USD/EUR/GBP cross-border FX landed-cost index & dispatched signed JSON payload.",
        run_count: 9,
        created_at: minAgo(2880),
      },
      {
        id: "task-daily-pnl-audit",
        title: "24h Exness Demo PnL, Win-Rate & Risk Audit Report",
        category: "DAILY_PNL_REPORT",
        schedule_cron: "55 23 * * *",
        target_channel: "Owner Vault Archive",
        webhook_url: null,
        payload_config: { enforceMaxDrawdownPct: 5.0, riskPerTradePct: 1.0 },
        enabled: true,
        last_run_at: minAgo(420),
        last_status: "SUCCESS",
        last_output:
          "Daily Audit: +$229.90 (+2.21%), Win Rate 71.4%, Max Intraday DD 0.92% (Well within 5.0% circuit breaker).",
        run_count: 6,
        created_at: minAgo(4320),
      },
    ],
    logs: [
      {
        id: crypto.randomUUID(),
        source: "MT5_EXECUTOR",
        level: "INFO",
        message:
          "Exness Demo Lock Verified (ACCOUNT_TRADE_MODE_DEMO). Symbols mapped: XAUUSDm, EURUSDm, GBPUSDm, BTCUSDm.",
        metadata: { syncIntervalSec: 2, riskPct: 1.0, maxDailyLossPct: 5.0 },
        created_at: minAgo(2),
      },
      {
        id: crypto.randomUUID(),
        source: "SECURITY",
        level: "INFO",
        message:
          "Owner-Only Private Vault active. Service keys & MT5 credentials locked strictly to server runtime.",
        metadata: { publicAccess: false },
        created_at: minAgo(8),
      },
    ],
    mkLessons: [],
  };
}

function getVault(): MemoryVault {
  if (!globalThis.__EXNESS_PRIVATE_VAULT__) {
    const initial = createInitialMemoryVault();
    initial.mkLessons = hydrateInitialMemoryLessons(initial.tradeHistory);
    globalThis.__EXNESS_PRIVATE_VAULT__ = initial;
  } else if (!globalThis.__EXNESS_PRIVATE_VAULT__.mkLessons) {
    globalThis.__EXNESS_PRIVATE_VAULT__.mkLessons = hydrateInitialMemoryLessons(
      globalThis.__EXNESS_PRIVATE_VAULT__.tradeHistory
    );
  }
  return globalThis.__EXNESS_PRIVATE_VAULT__;
}

const COMMENT_CODE_STRATEGY_MAP: Record<string, string> = {
  ...STRATEGY_CODE_TO_NAME,
  EMA_RSI: "EMA 21 Pullback Strategy",
  SMC_BOS: "Breakout Retest Strategy",
  BB_ATR: "Breakout Strategy",
  MTF_H1_M15: "Multi-Strategy Confluence Master",
};

function inferStrategyUsed(row: Partial<ClosedTrade> & { strategy_used?: string }): string {
  if (row.strategy_used && row.strategy_used.trim() && row.strategy_used.trim().toUpperCase() !== "UNKNOWN") return row.strategy_used.trim();
  const reason = row.close_reason || "";
  for (const [code, fullName] of Object.entries(COMMENT_CODE_STRATEGY_MAP)) if (reason.includes(code)) return fullName;
  const recorded = reason.match(/Strategy:\s*(.+)$/i)?.[1]?.trim();
  if (recorded) return recorded;
  return "Unknown strategy (legacy record)";
}

function inferSignalStrategy(sig: AISignal): AISignal {
  if (sig.strategy_used) return sig;
  const lead = sig.rationale?.match(/Lead:\s*([^.;]+)/)?.[1]?.trim();
  const winner = sig.rationale?.match(/\[Winner:\s*([^|\]]+)/)?.[1]?.trim();
  return { ...sig, strategy_used: lead || winner || "Unknown strategy (legacy record)" };
}

// ============================================================================
// Unified Data Access Layer (Uses Supabase when configured, else Server Vault)
// ============================================================================
async function readAllRows<T>(sb: SupabaseClient, table: string, orderColumn: string): Promise<T[]> {
  const rows: T[] = [];
  const pageSize = 1000;
  const maxPages = 100;
  for (let page = 0; page < maxPages; page++) {
    const from = page * pageSize;
    const { data, error } = await sb.from(table).select("*").order(orderColumn, { ascending: false }).range(from, from + pageSize - 1);
    if (error) throw new Error(`Failed loading complete ${table} history: ${error.message}`);
    const batch = (data || []) as T[];
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
  }
  throw new Error(`${table} exceeded ${pageSize * maxPages} rows; refusing to silently truncate durable history.`);
}

export async function getDashboardSnapshot(): Promise<DashboardSnapshot> {
  const sb = getServerSupabase();
  if (sb) {
    const [ctrlRes, posRes, allHistory, sigRes, taskRes, logRes, allLessons] = await Promise.all([
      sb.from("worker_control").select("*").eq("id", 1).single(),
      sb.from("open_positions").select("*").order("opened_at", { ascending: false }),
      readAllRows<ClosedTrade>(sb, "trade_history", "closed_at"),
      sb.from("signals").select("*").order("created_at", { ascending: false }).limit(32),
      sb.from("automation_tasks").select("*").order("created_at", { ascending: false }),
      sb.from("worker_logs").select("*").order("created_at", { ascending: false }).limit(50),
      readAllRows<MkMentalityLesson>(sb, "mk_mentality_lessons", "created_at"),
    ]);

    if (!ctrlRes.error && ctrlRes.data) {
      const normalizedHistory = (allHistory as ClosedTrade[]).map((tr) => ({
        ...tr,
        strategy_used: inferStrategyUsed(tr),
      }));
      const normalizedSignals = ((sigRes.data || []) as AISignal[]).map(inferSignalStrategy);

      // Auto-analyze any newly closed trades in Supabase that don't yet have an Mk Mentality Post-Mortem lesson
      let mkLessons = (allLessons as MkMentalityLesson[]).map((row) => ({
        ...row,
        trade_id: Number(row.trade_id),
        pnl: Number(row.pnl),
      }));

      const recordedIds = new Set(mkLessons.map((l) => Number(l.trade_id)));
      const missingTrades = normalizedHistory.filter((tr) => !recordedIds.has(Number(tr.ticket)));

      if (missingTrades.length > 0) {
        const insertedLessons: MkMentalityLesson[] = [];
        for (let offset = 0; offset < missingTrades.length; offset += 200) {
          const newLessons = missingTrades.slice(offset, offset + 200).map((tr) => buildLessonFromClosedTrade(tr));
          const { data } = await sb.from("mk_mentality_lessons").upsert(newLessons, { onConflict: "trade_id" }).select("*");
          if (data) insertedLessons.push(...(data as MkMentalityLesson[]));
        }
        if (insertedLessons.length > 0) {
          mkLessons = [
            ...insertedLessons.map((r) => ({ ...r, trade_id: Number(r.trade_id), pnl: Number(r.pnl) })),
            ...mkLessons,
          ];
        }
      }

      return {
        storageMode: "SUPABASE_CONNECTED",
        control: {
          ...ctrlRes.data,
          demo_mode_locked: true,
          // Display only the approved Demo identity unless a separately verified identity source is added.
          account_login: `${APPROVED_MT5_SERVER} #${APPROVED_MT5_LOGIN}`,
          account_server: APPROVED_MT5_SERVER,
        } as WorkerControlState,
        openPositions: (posRes.data || []) as OpenPosition[],
        tradeHistory: normalizedHistory,
        signals: normalizedSignals,
        tasks: (taskRes.data || []) as AutomationTask[],
        logs: (logRes.data || []) as WorkerLog[],
        mkLessons,
        strategyLeaderboard: computeStrategyLeaderboard(normalizedHistory),
      };
    }
  }

  const vault = getVault();
  // Gently micro-tick open demo positions in preview mode so floating Equity/PnL feels live
  let floatingSum = 0;
  vault.openPositions = vault.openPositions.map((pos) => {
    const jitterFactor = pos.symbol === "XAUUSD" ? 0.35 : pos.symbol === "BTCUSD" ? 18 : 0.00012;
    const delta = (Math.sin(Date.now() / 5000 + pos.ticket) * jitterFactor);
    const nextPrice = Number(
      (pos.current_price + delta * 0.15).toFixed(
        pos.symbol === "EURUSD" || pos.symbol === "GBPUSD" ? 5 : 2
      )
    );
    const priceDiff = pos.side === "BUY" ? nextPrice - pos.open_price : pos.open_price - nextPrice;
    const contractScale =
      pos.symbol === "XAUUSD" ? 100 : pos.symbol === "BTCUSD" ? 1 : 100000;
    const profit = Number((priceDiff * pos.volume * contractScale).toFixed(2));
    floatingSum += profit;
    return { ...pos, current_price: nextPrice, profit_usd: profit, synced_at: new Date().toISOString() };
  });

  vault.control.equity = Number((vault.control.balance + floatingSum).toFixed(2));
  vault.control.todays_pnl_usd = Number(
    (vault.control.equity - vault.control.day_start_equity).toFixed(2)
  );
  vault.control.todays_pnl_pct = Number(
    ((vault.control.todays_pnl_usd / vault.control.day_start_equity) * 100).toFixed(2)
  );
  vault.control.demo_mode_locked = true;

  return {
    storageMode: "SERVER_ENCRYPTED_MEMORY",
    control: {
      ...vault.control,
      account_login: `${APPROVED_MT5_SERVER} #${APPROVED_MT5_LOGIN}`,
      account_server: APPROVED_MT5_SERVER,
    },
    openPositions: [...vault.openPositions],
    tradeHistory: [...vault.tradeHistory],
    signals: [...vault.signals],
    tasks: [...vault.tasks],
    logs: [...vault.logs],
    mkLessons: [...vault.mkLessons],
    strategyLeaderboard: computeStrategyLeaderboard(vault.tradeHistory),
  };
}

export async function appendWorkerLog(
  source: WorkerLog["source"],
  level: WorkerLog["level"],
  message: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  const entry: WorkerLog = {
    id: crypto.randomUUID(),
    source,
    level,
    message,
    metadata,
    created_at: new Date().toISOString(),
  };

  const sb = getServerSupabase();
  if (sb) {
    await sb.from("worker_logs").insert({
      source: entry.source,
      level: entry.level,
      message: entry.message,
      metadata: entry.metadata,
    });
    return;
  }

  const vault = getVault();
  vault.logs = [entry, ...vault.logs].slice(0, 80);
}

export async function saveGeneratedSignals(newSignals: Omit<AISignal, "id" | "created_at">[]): Promise<AISignal[]> {
  const nowIso = new Date().toISOString();
  const sb = getServerSupabase();

  if (sb) {
    // Strip transient in-memory UI breakdown array before inserting into Supabase
    // and gracefully retry if optional strategy_used/confluence_count columns aren't migrated yet
    const fullPayload = newSignals.map(({ strategy_breakdown: _sb, ...rest }) => {
      void _sb;
      return rest;
    });

    const firstAttempt = await sb.from("signals").insert(fullPayload).select("*");
    let insertedRows = firstAttempt.data;

    if (firstAttempt.error) {
      const compatPayload = newSignals.map(
        ({ strategy_breakdown: _sb, strategy_used: _su, confluence_count: _cc, ...baseCols }) => {
          void _sb;
          void _su;
          void _cc;
          return baseCols;
        }
      );
      const fallbackAttempt = await sb.from("signals").insert(compatPayload).select("*");
      insertedRows = fallbackAttempt.data;
    }

    await sb
      .from("worker_control")
      .update({ ai_last_scan_at: nowIso, updated_at: nowIso })
      .eq("id", 1);

    return ((insertedRows || []) as AISignal[]).map((row, idx) => ({
      ...row,
      strategy_used: row.strategy_used || newSignals[idx]?.strategy_used,
      confluence_count: row.confluence_count ?? newSignals[idx]?.confluence_count,
      strategy_breakdown: newSignals[idx]?.strategy_breakdown,
    }));
  }

  const vault = getVault();
  const hydrated: AISignal[] = newSignals.map((s) => ({
    ...s,
    id: crypto.randomUUID(),
    created_at: nowIso,
  }));
  vault.signals = [...hydrated, ...vault.signals].slice(0, 40);
  vault.control.ai_last_scan_at = nowIso;
  vault.control.updated_at = nowIso;
  return hydrated;
}

export async function setWorkerRunningState(running: boolean): Promise<WorkerControlState> {
  const nowIso = new Date().toISOString();
  const sb = getServerSupabase();

  await appendWorkerLog(
    "AI_BRAIN",
    running ? "INFO" : "WARN",
    running
      ? "Owner activated 24/7 AI Market Brain & Exness Demo Executor."
      : "Owner paused 24/7 AI Worker. Existing SL/TP protection remains active.",
    { ai_worker_running: running }
  );

  if (sb) {
    const { data } = await sb
      .from("worker_control")
      .update({ ai_worker_running: running, demo_mode_locked: true, updated_at: nowIso })
      .eq("id", 1)
      .select("*")
      .single();
    if (data) return data as WorkerControlState;
  }

  const vault = getVault();
  vault.control.ai_worker_running = running;
  vault.control.demo_mode_locked = true;
  vault.control.updated_at = nowIso;
  return { ...vault.control };
}

export async function triggerEmergencyCloseAll(): Promise<{ closedCount: number; control: WorkerControlState }> {
  const nowIso = new Date().toISOString();
  const sb = getServerSupabase();

  if (sb) {
    const { data: openRows } = await sb.from("open_positions").select("*");
    const count = (openRows || []).length;

    await sb
      .from("worker_control")
      .update({
        emergency_close_all: true,
        ai_worker_running: false,
        demo_mode_locked: true,
        updated_at: nowIso,
      })
      .eq("id", 1);

    await appendWorkerLog(
      "EMERGENCY",
      "CRITICAL",
      `EMERGENCY KILL-SWITCH ACTIVATED BY OWNER: Signaled MT5 Worker to liquidate ${count} open position(s) & halt AI trading.`,
      { closedQueued: count }
    );

    const { data: ctrl } = await sb.from("worker_control").select("*").eq("id", 1).single();
    return { closedCount: count, control: ctrl as WorkerControlState };
  }

  const vault = getVault();
  const closedCount = vault.openPositions.length;

  // Move open positions into closed history immediately in preview mode
  for (const pos of vault.openPositions) {
    vault.balanceDelta = undefined as never;
    vault.control.balance = Number((vault.control.balance + pos.profit_usd).toFixed(2));
    const closedRow: ClosedTrade = {
      ticket: pos.ticket,
      symbol: pos.symbol,
      side: pos.side,
      volume: pos.volume,
      entry_price: pos.open_price,
      close_price: pos.current_price,
      stop_loss: pos.stop_loss,
      take_profit: pos.take_profit,
      pnl_usd: pos.profit_usd,
      pnl_pct: Number(((pos.profit_usd / vault.control.balance) * 100).toFixed(2)),
      result: pos.profit_usd > 0 ? "WIN" : pos.profit_usd < 0 ? "LOSS" : "BREAKEVEN",
      strategy_used: pos.strategy_used || "Unknown strategy (legacy record)",
      close_reason: "EMERGENCY CLOSE ALL",
      opened_at: pos.opened_at,
      closed_at: nowIso,
    };
    vault.tradeHistory.unshift(closedRow);
    vault.mkLessons.unshift({
      id: crypto.randomUUID(),
      ...buildLessonFromClosedTrade(closedRow),
      created_at: nowIso,
    });
  }

  vault.openPositions = [];
  vault.control.equity = vault.control.balance;
  vault.control.ai_worker_running = false;
  vault.control.emergency_close_all = false;
  vault.control.updated_at = nowIso;

  await appendWorkerLog(
    "EMERGENCY",
    "CRITICAL",
    `EMERGENCY CLOSE ALL EXECUTED: Liquidated ${closedCount} open Exness Demo position(s) at market & locked AI Worker to STOPPED.`,
    { closedCount }
  );

  return { closedCount, control: { ...vault.control } };
}

// Type augmentation helper cleanup
declare module "@/types/system" {}
interface MemoryVault {
  balanceDelta?: never;
}

export async function createAutomationTask(input: {
  title: string;
  category: AutomationTask["category"];
  schedule_cron: string;
  target_channel: string;
  webhook_url?: string | null;
  payload_config?: Record<string, unknown>;
}): Promise<AutomationTask> {
  const sb = getServerSupabase();
  const row = {
    title: input.title.trim(),
    category: input.category,
    schedule_cron: input.schedule_cron.trim() || "0 */4 * * *",
    target_channel: input.target_channel.trim() || "Dashboard + Webhook",
    webhook_url: input.webhook_url?.trim() || null,
    payload_config: input.payload_config || {},
    enabled: true,
    last_status: "SCHEDULED",
    run_count: 0,
  };

  if (sb) {
    const { data } = await sb.from("automation_tasks").insert(row).select("*").single();
    if (data) {
      await appendWorkerLog("TASK_WORKER", "INFO", `Created scheduled AI task: "${row.title}" (${row.schedule_cron})`);
      return data as AutomationTask;
    }
  }

  const vault = getVault();
  const created: AutomationTask = {
    id: crypto.randomUUID(),
    ...row,
    last_run_at: null,
    last_output: null,
    created_at: new Date().toISOString(),
  };
  vault.tasks.unshift(created);
  await appendWorkerLog("TASK_WORKER", "INFO", `Created scheduled AI task: "${row.title}" (${row.schedule_cron})`);
  return created;
}

export async function updateAutomationTask(
  id: string,
  patch: Partial<Pick<AutomationTask, "enabled" | "last_run_at" | "last_status" | "last_output" | "run_count">>
): Promise<AutomationTask | null> {
  const sb = getServerSupabase();
  if (sb) {
    const { data } = await sb
      .from("automation_tasks")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    return (data as AutomationTask) || null;
  }

  const vault = getVault();
  const idx = vault.tasks.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  vault.tasks[idx] = { ...vault.tasks[idx], ...patch };
  return vault.tasks[idx];
}

export async function deleteAutomationTask(id: string): Promise<boolean> {
  const sb = getServerSupabase();
  if (sb) {
    await sb.from("automation_tasks").delete().eq("id", id);
    return true;
  }
  const vault = getVault();
  vault.tasks = vault.tasks.filter((t) => t.id !== id);
  return true;
}

export async function toggleMkMentalityRule(
  id: string,
  isActive: boolean
): Promise<MkMentalityLesson | null> {
  const sb = getServerSupabase();
  if (sb) {
    const { data } = await sb
      .from("mk_mentality_lessons")
      .update({ is_active_rule: isActive })
      .eq("id", id)
      .select("*")
      .single();
    return (data as MkMentalityLesson) || null;
  }

  const vault = getVault();
  const idx = vault.mkLessons.findIndex((l) => l.id === id);
  if (idx === -1) return null;
  vault.mkLessons[idx] = { ...vault.mkLessons[idx], is_active_rule: isActive };
  return vault.mkLessons[idx];
}

export async function createCustomMkMentalityRule(input: {
  symbol: string;
  side: "BUY" | "SELL";
  mistake_signature: string;
  reason_why: string;
  future_rule: string;
}): Promise<MkMentalityLesson> {
  const tradeId = -Math.floor(Date.now() / 1000);
  const row: Omit<MkMentalityLesson, "id" | "created_at"> = {
    trade_id: tradeId,
    symbol: input.symbol,
    side: input.side,
    strategy_used: "Owner Mk Mentality Guardrail",
    result: "LOSS",
    pnl: 0,
    reason_why: input.reason_why.trim(),
    future_rule: input.future_rule.trim(),
    mistake_signature: `${input.symbol}:${input.side}:${input.mistake_signature}`,
    is_active_rule: true,
  };

  const sb = getServerSupabase();
  if (sb) {
    const { data } = await sb
      .from("mk_mentality_lessons")
      .insert(row)
      .select("*")
      .single();
    if (data) return data as MkMentalityLesson;
  }

  const vault = getVault();
  const created: MkMentalityLesson = {
    id: crypto.randomUUID(),
    ...row,
    created_at: new Date().toISOString(),
  };
  vault.mkLessons.unshift(created);
  return created;
}

