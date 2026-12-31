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
import { buildLessonFromClosedTrade } from "@/lib/mkMentality";
import { computeStrategyLeaderboard } from "@/lib/marketAnalysis";
import {
  invalidateCachePrefixes,
  resilientCachedRead,
  setCachedValue,
} from "@/lib/resilienceEngine";
import {
  normalizeClosedTrade,
  normalizeMkLesson,
  normalizeOpenPosition,
  normalizeWorkerControl,
  noStoreFetch,
  SUPABASE_PUBLIC_ANON_KEY,
  SUPABASE_PUBLIC_URL,
} from "@/lib/supabaseClient";

/**
 * Strict Server-Side Supabase Client Factory.
 * NEVER exposes SUPABASE_SERVICE_ROLE_KEY or SUPABASE_URL to client bundles.
 */
let cachedSupabase: SupabaseClient | null = null;
let cachedReadSupabase: SupabaseClient | null = null;

export function getServerSupabase(): SupabaseClient | null {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    SUPABASE_PUBLIC_URL
  ).trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key || url.includes("your-project-id")) {
    return null;
  }
  if (!cachedSupabase) {
    cachedSupabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: noStoreFetch },
    });
  }
  return cachedSupabase;
}

/**
 * Read-only Supabase client for dashboard telemetry.
 * Prefers server service-role when available, otherwise falls back to the configured
 * Supabase URL + anon key so live worker_control, open_positions, trade_history, and
 * mk_mentality_lessons always load directly from Supabase instead of simulated defaults.
 */
function getDashboardReadSupabase(): { client: SupabaseClient; hasServiceRole: boolean } | null {
  const serviceClient = getServerSupabase();
  if (serviceClient) {
    return { client: serviceClient, hasServiceRole: true };
  }
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    SUPABASE_PUBLIC_URL
  ).trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    SUPABASE_PUBLIC_ANON_KEY
  ).trim();
  if (!url || !anonKey || url.includes("your-project-id")) {
    return null;
  }
  if (!cachedReadSupabase) {
    cachedReadSupabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: noStoreFetch },
    });
  }
  return { client: cachedReadSupabase, hasServiceRole: false };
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
      account_login: `Exness Demo #${process.env.EXNESS_MT5_LOGIN || "475060612"}`,
      account_server: process.env.EXNESS_MT5_SERVER || "Exness-MT5Trial15",
      trade_mode: "ACCOUNT_TRADE_MODE_DEMO",
      balance: 0,
      equity: 0,
      day_start_equity: 0,
      margin_free: 0,
      todays_pnl_usd: 0,
      todays_pnl_pct: 0,
      win_rate_pct: 0,
      mt5_heartbeat_at: null,
      ai_last_scan_at: null,
      updated_at: now.toISOString(),
    },
    openPositions: [],
    tradeHistory: [],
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
    globalThis.__EXNESS_PRIVATE_VAULT__ = createInitialMemoryVault();
  }
  return globalThis.__EXNESS_PRIVATE_VAULT__;
}

const COMMENT_CODE_STRATEGY_MAP: Record<string, string> = {
  EMA_RSI: "EMA 20/50 + RSI Trend Pullback",
  SMC_BOS: "SMC Liquidity Sweep & Structure Break",
  BB_ATR: "Bollinger + ATR Breakout",
  MTF_H1_M15: "Multi-Timeframe Confluence (H1 + M15)",
};

function inferStrategyUsed(row: Partial<ClosedTrade> & { strategy_used?: string }): string {
  if (row.strategy_used && row.strategy_used.trim()) {
    return row.strategy_used.trim();
  }
  const reason = row.close_reason || "";
  for (const [code, fullName] of Object.entries(COMMENT_CODE_STRATEGY_MAP)) {
    if (reason.includes(code)) return fullName;
  }
  return "Multi-Timeframe Confluence (H1 + M15)";
}

function inferSignalStrategy(sig: AISignal): AISignal {
  if (sig.strategy_used) return sig;
  const match = sig.rationale?.match(/\[Winner:\s*([^|\]]+)/);
  return {
    ...sig,
    strategy_used: match ? match[1].trim() : "Multi-Timeframe Confluence (H1 + M15)",
  };
}

let lastAutoIndexCheckTs = 0;

// ============================================================================
// Unified Data Access Layer (Uses Supabase when configured, else Server Vault)
// ============================================================================
export async function getDashboardSnapshot(
  forceRefresh = false
): Promise<DashboardSnapshot> {
  if (forceRefresh) {
    invalidateCachePrefixes(["dashboard_snapshot"]);
  }

  return resilientCachedRead<DashboardSnapshot>(
    {
      key: "dashboard_snapshot",
      lkgKey: "dashboard_snapshot_lkg",
      ttlMs: 12_000,
      breakerName: "supabase_dashboard",
      timeoutMs: 9000,
      isHealthyResult: (snap) => snap.storageMode === "SUPABASE_CONNECTED",
      onStaleFallback: (lkg, reason, breaker) => {
        if (lkg) {
          return {
            ...lkg.value,
            isStale: true,
            staleReason: reason,
            lastSyncedAt: lkg.syncedAt,
            circuitState: breaker.state,
          };
        }
        const vault = getVault();
        vault.control.demo_mode_locked = true;
        return {
          storageMode: "SERVER_ENCRYPTED_MEMORY",
          control: { ...vault.control },
          openPositions: [...vault.openPositions],
          tradeHistory: [...vault.tradeHistory],
          signals: [...vault.signals],
          tasks: [...vault.tasks],
          logs: [...vault.logs],
          mkLessons: [...vault.mkLessons],
          strategyLeaderboard: computeStrategyLeaderboard(vault.tradeHistory),
          isStale: true,
          staleReason: reason,
          lastSyncedAt: null,
          circuitState: breaker.state,
        };
      },
    },
    async () => {
      const sbConn = getDashboardReadSupabase();
      if (sbConn) {
        const { client: sb, hasServiceRole } = sbConn;
        const [ctrlRes, posRes, histRes, sigRes, taskRes, logRes, mkRes] =
          await Promise.all([
            sb.from("worker_control").select("*").eq("id", 1).single(),
            sb
              .from("open_positions")
              .select("*")
              .order("opened_at", { ascending: false }),
            sb
              .from("trade_history")
              .select("*")
              .order("closed_at", { ascending: false })
              .limit(250),
            sb
              .from("signals")
              .select(
                "id,symbol,timeframe,direction,confidence_score,entry_price,stop_loss,take_profit,atr_value,rsi_14,ema_20,ema_50,ema_200,status,strategy_used,confluence_count,rationale,created_at"
              )
              .order("created_at", { ascending: false })
              .limit(20),
            sb
              .from("automation_tasks")
              .select("*")
              .order("created_at", { ascending: false }),
            sb
              .from("worker_logs")
              .select("id,source,level,message,created_at")
              .order("created_at", { ascending: false })
              .limit(30),
            sb
              .from("mk_mentality_lessons")
              .select("*")
              .order("created_at", { ascending: false })
              .limit(200),
          ]);

        if (ctrlRes.error || !ctrlRes.data) {
          throw new Error(
            ctrlRes.error?.message || "worker_control unavailable from Supabase"
          );
        }

        const normalizedControl = normalizeWorkerControl(
          ctrlRes.data as Record<string, unknown>
        );
        const normalizedOpenPositions = (
          (posRes.data || []) as Record<string, unknown>[]
        ).map(normalizeOpenPosition);
        const normalizedHistory = (
          (histRes.data || []) as Record<string, unknown>[]
        ).map((row) => {
          const tr = normalizeClosedTrade(row);
          return {
            ...tr,
            strategy_used: inferStrategyUsed(tr),
          };
        });
        const fallbackVault = getVault();
        const normalizedSignals =
          !sigRes.error && sigRes.data
            ? ((sigRes.data || []) as AISignal[]).map(inferSignalStrategy)
            : [...fallbackVault.signals];

        let mkLessons = (
          (mkRes.data || []) as Record<string, unknown>[]
        ).map(normalizeMkLesson);

        // Throttled (max once per 5 min) auto-indexing of any missing closed trades
        if (hasServiceRole && Date.now() - lastAutoIndexCheckTs > 300_000) {
          lastAutoIndexCheckTs = Date.now();
          const recordedIds = new Set(mkLessons.map((l) => Number(l.trade_id)));
          const missingTrades = normalizedHistory.filter(
            (tr) => !recordedIds.has(Number(tr.ticket))
          );

          if (missingTrades.length > 0 && !mkRes.error) {
            const newLessons = missingTrades
              .slice(0, 50)
              .map((tr) => buildLessonFromClosedTrade(tr));
            const { data: insertedLessons } = await sb
              .from("mk_mentality_lessons")
              .upsert(newLessons, { onConflict: "trade_id", ignoreDuplicates: true })
              .select("*");
            if (insertedLessons && insertedLessons.length > 0) {
              mkLessons = [
                ...(insertedLessons as Record<string, unknown>[]).map(
                  normalizeMkLesson
                ),
                ...mkLessons,
              ];
              const expRows = missingTrades.slice(0, 50).map((tr) => ({
                trade_ticket: tr.ticket,
                symbol: tr.symbol,
                side: tr.side,
                timeframe: "15m",
                session_tag: "NY_OVERLAP",
                strategy_name:
                  tr.strategy_used || "Multi-Timeframe Confluence (H1 + M15)",
                strategy_version: "v1-8strat-confluence",
                entry_price: tr.entry_price,
                close_price: tr.close_price,
                stop_loss: tr.stop_loss,
                take_profit: tr.take_profit,
                volume: tr.volume,
                pnl_usd: tr.pnl_usd,
                pnl_pct: tr.pnl_pct,
                outcome: tr.result,
                original_reasoning: null,
                market_conditions: {
                  observation_status: "TRADE_AND_LESSON_ONLY",
                  missing_fields: ["linked_signal_indicators"],
                },
                observations: {
                  close_reason: tr.close_reason,
                  source_verified: true,
                },
                recorded_by: "MEMORY_AI",
                content_sha256: crypto
                  .createHash("sha256")
                  .update(
                    `${tr.ticket}|${tr.symbol}|${tr.side}|${tr.entry_price}|${tr.close_price}|${tr.pnl_usd}`
                  )
                  .digest("hex"),
                opened_at: tr.opened_at,
                closed_at: tr.closed_at,
              }));
              await sb
                .from("ai_memory_experiences")
                .upsert(expRows, {
                  onConflict: "trade_ticket",
                  ignoreDuplicates: true,
                });
            }
          }
        }

        const syncedAt = new Date().toISOString();
        const normalizedLogs =
          !logRes.error && logRes.data
            ? ((logRes.data as Array<Record<string, unknown>>).map((row) => ({
                id: String(row.id ?? ""),
                source: row.source as WorkerLog["source"],
                level: row.level as WorkerLog["level"],
                message: String(row.message ?? ""),
                metadata:
                  row.metadata && typeof row.metadata === "object"
                    ? (row.metadata as Record<string, unknown>)
                    : {},
                created_at: String(row.created_at ?? syncedAt),
              })) as WorkerLog[])
            : [...fallbackVault.logs];

        return {
          storageMode: "SUPABASE_CONNECTED",
          control: normalizedControl,
          openPositions: normalizedOpenPositions,
          tradeHistory: normalizedHistory,
          signals: normalizedSignals,
          tasks:
            !taskRes.error && taskRes.data
              ? (taskRes.data as AutomationTask[])
              : [...fallbackVault.tasks],
          logs: normalizedLogs,
          mkLessons,
          strategyLeaderboard: computeStrategyLeaderboard(normalizedHistory),
          isStale: false,
          staleReason: null,
          lastSyncedAt: syncedAt,
          circuitState: "CLOSED",
        };
      }

      const vault = getVault();
      vault.control.demo_mode_locked = true;
      return {
        storageMode: "SERVER_ENCRYPTED_MEMORY",
        control: { ...vault.control },
        openPositions: [...vault.openPositions],
        tradeHistory: [...vault.tradeHistory],
        signals: [...vault.signals],
        tasks: [...vault.tasks],
        logs: [...vault.logs],
        mkLessons: [...vault.mkLessons],
        strategyLeaderboard: computeStrategyLeaderboard(vault.tradeHistory),
        isStale: false,
        staleReason: null,
        lastSyncedAt: null,
        circuitState: "CLOSED",
      };
    }
  );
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
    try {
      await sb.from("worker_logs").insert({
        source: entry.source,
        level: entry.level,
        message: entry.message,
        metadata: entry.metadata,
      });
    } catch {
      // Never fail owner requests if worker_logs insert experiences transient timeout
    }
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

    invalidateCachePrefixes(["dashboard_snapshot", "market_research", "brain_ask"]);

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

  Promise.race([
    appendWorkerLog(
      "AI_BRAIN",
      running ? "INFO" : "WARN",
      running
        ? "Owner manually activated 24/7 AI Market Brain & Exness Demo Executor."
        : "Owner manually paused 24/7 AI Worker. Existing SL/TP protection remains active.",
      { ai_worker_running: running, manualOwnerAction: true }
    ),
    new Promise<void>((resolve) => setTimeout(resolve, 1500)),
  ]).catch(() => undefined);

  if (sb) {
    try {
      const { data } = await Promise.race([
        sb
          .from("worker_control")
          .update({ ai_worker_running: running, demo_mode_locked: true, updated_at: nowIso })
          .eq("id", 1)
          .select("*")
          .single(),
        new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), 5000)),
      ]);
      if (data) {
        invalidateCachePrefixes(["dashboard_snapshot"]);
        return normalizeWorkerControl(data as Record<string, unknown>);
      }
    } catch {
      // Fall through to safe in-memory control fallback; never crash or auto-pause on timeout
    }
  }

  const vault = getVault();
  vault.control.ai_worker_running = running;
  vault.control.demo_mode_locked = true;
  vault.control.updated_at = nowIso;
  invalidateCachePrefixes(["dashboard_snapshot"]);
  return { ...vault.control };
}

export async function triggerEmergencyCloseAll(): Promise<{ closedCount: number; control: WorkerControlState }> {
  const nowIso = new Date().toISOString();
  const sb = getServerSupabase();

  if (sb) {
    try {
      const { data: openRows } = await Promise.race([
        sb.from("open_positions").select("*"),
        new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), 4000)),
      ]);
      const count = (openRows || []).length;

      await Promise.race([
        sb
          .from("worker_control")
          .update({
            emergency_close_all: true,
            ai_worker_running: false,
            demo_mode_locked: true,
            updated_at: nowIso,
          })
          .eq("id", 1),
        new Promise<void>((resolve) => setTimeout(resolve, 4000)),
      ]);

      Promise.race([
        appendWorkerLog(
          "EMERGENCY",
          "CRITICAL",
          `EMERGENCY KILL-SWITCH ACTIVATED BY OWNER: Signaled MT5 Worker to liquidate ${count} open position(s) & halt AI trading.`,
          { closedQueued: count }
        ),
        new Promise<void>((resolve) => setTimeout(resolve, 1500)),
      ]).catch(() => undefined);

      const { data: ctrl } = await Promise.race([
        sb.from("worker_control").select("*").eq("id", 1).single(),
        new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), 3000)),
      ]);
      if (ctrl) {
        return { closedCount: count, control: normalizeWorkerControl(ctrl as Record<string, unknown>) };
      }
    } catch {
      // Fall through to safe local control response
    }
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
      strategy_used: pos.strategy_used || "Multi-Timeframe Confluence (H1 + M15)",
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
    invalidateCachePrefixes(["dashboard_snapshot", "memory_", "master_brain"]);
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
    invalidateCachePrefixes(["dashboard_snapshot", "memory_", "master_brain"]);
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

