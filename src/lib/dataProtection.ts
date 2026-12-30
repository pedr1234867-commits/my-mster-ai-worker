import {
  ClosedTrade,
  DashboardSnapshot,
  MkMentalityLesson,
  OpenPosition,
  WorkerControlState,
} from "@/types/system";

/**
 * Strict Data-Protection Policy for Personal AI Trading Workstation.
 *
 * 1. NEVER auto-delete, truncate, or seed/overwrite `trade_history`,
 *    `mk_mentality_lessons`, `mk_trading_journal`, `open_positions`, or
 *    `worker_control` in Supabase on app load, build, or deployment.
 * 2. NEVER re-enable hardcoded fake/simulated demo trades or fake MK Mentality rules.
 * 3. ALWAYS preserve the live Exness MT5 Supabase sync (`balance`, `equity`,
 *    `openPositions`, `tradeHistory`, `mkLessons`) intact across all updates.
 */
export const PROTECTED_SUPABASE_TABLES = [
  "trade_history",
  "mk_mentality_lessons",
  "mk_trading_journal",
  "open_positions",
  "worker_control",
  "ai_memory_experiences",
  "ai_memory_long_term",
  "ai_memory_short_term",
  "ai_memory_backups",
] as const;

/**
 * 5-minute (300-second) heartbeat grace window so minor network or Supabase
 * delays never mark the MT5 runner disconnected or auto-pause the AI Worker.
 */
export const WORKER_HEARTBEAT_GRACE_SECONDS = 300;
export const WORKER_HEARTBEAT_GRACE_MS = WORKER_HEARTBEAT_GRACE_SECONDS * 1000;

export function isWorkerHeartbeatWithinGrace(
  heartbeatAt: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!heartbeatAt) return false;
  const parsed = Date.parse(heartbeatAt);
  if (!Number.isFinite(parsed) || parsed <= 0) return false;
  return nowMs - parsed <= WORKER_HEARTBEAT_GRACE_MS;
}

export const DATA_PROTECTION_POLICY = {
  neverTruncateOrSeedOnLoadBuildDeploy: true,
  neverInjectSimulatedTradesOrRules: true,
  preserveLiveExnessMt5SupabaseSync: true,
  workerHeartbeatGraceSeconds: WORKER_HEARTBEAT_GRACE_SECONDS,
  protectedTables: PROTECTED_SUPABASE_TABLES,
} as const;

export interface LiveCoreTelemetry {
  control: WorkerControlState;
  openPositions: OpenPosition[];
  tradeHistory: ClosedTrade[];
  mkLessons: MkMentalityLesson[];
}

export function createDefaultControl(
  partial?: Partial<WorkerControlState> | null
): WorkerControlState {
  return {
    id: Number(partial?.id ?? 1),
    ai_worker_running:
      partial?.ai_worker_running === undefined || partial?.ai_worker_running === null
        ? true
        : Boolean(partial.ai_worker_running),
    demo_mode_locked: true,
    emergency_close_all: Boolean(partial?.emergency_close_all ?? false),
    risk_per_trade_pct: Number(partial?.risk_per_trade_pct ?? 1.0),
    max_daily_loss_pct: Number(partial?.max_daily_loss_pct ?? 5.0),
    circuit_breaker_tripped: Boolean(partial?.circuit_breaker_tripped ?? false),
    account_login: String(partial?.account_login || "Exness Demo #475060612"),
    account_server: String(partial?.account_server || "Exness-MT5Trial15"),
    trade_mode: "ACCOUNT_TRADE_MODE_DEMO",
    balance: Number(partial?.balance ?? 0),
    equity: Number(partial?.equity ?? 0),
    day_start_equity: Number(partial?.day_start_equity ?? 0),
    margin_free: Number(partial?.margin_free ?? 0),
    todays_pnl_usd: Number(partial?.todays_pnl_usd ?? 0),
    todays_pnl_pct: Number(partial?.todays_pnl_pct ?? 0),
    win_rate_pct: Number(partial?.win_rate_pct ?? 0),
    mt5_heartbeat_at: partial?.mt5_heartbeat_at ?? null,
    ai_last_scan_at: partial?.ai_last_scan_at ?? null,
    updated_at: String(partial?.updated_at || new Date().toISOString()),
  };
}

export function createSafeInitialSnapshot(): DashboardSnapshot {
  return {
    storageMode: "SERVER_ENCRYPTED_MEMORY",
    control: createDefaultControl(),
    openPositions: [],
    tradeHistory: [],
    signals: [],
    tasks: [],
    logs: [],
    mkLessons: [],
    strategyLeaderboard: [],
  };
}

function normalizeSnapshotShape(raw: DashboardSnapshot): DashboardSnapshot {
  return {
    storageMode: raw?.storageMode === "SUPABASE_CONNECTED"
      ? "SUPABASE_CONNECTED"
      : "SERVER_ENCRYPTED_MEMORY",
    control: createDefaultControl(raw?.control),
    openPositions: Array.isArray(raw?.openPositions) ? raw.openPositions : [],
    tradeHistory: Array.isArray(raw?.tradeHistory) ? raw.tradeHistory : [],
    signals: Array.isArray(raw?.signals) ? raw.signals : [],
    tasks: Array.isArray(raw?.tasks) ? raw.tasks : [],
    logs: Array.isArray(raw?.logs) ? raw.logs : [],
    mkLessons: Array.isArray(raw?.mkLessons) ? raw.mkLessons : [],
    strategyLeaderboard: Array.isArray(raw?.strategyLeaderboard)
      ? raw.strategyLeaderboard
      : [],
  };
}

/**
 * Non-destructive telemetry merge:
 * - Real Supabase live Exness MT5 state (`balance`, `equity`, `openPositions`,
 *   `tradeHistory`, `mkLessons`) takes precedence and is never overwritten by
 *   stale or empty fallback snapshots.
 * - Never auto-pauses or flips `ai_worker_running` to `false` due to transient
 *   API/Supabase timeouts, heartbeat latency, or page reload fallbacks.
 * - Always yields a fully populated, crash-safe snapshot when `liveSupabase`
 *   or `apiSnapshot` is partial or delayed.
 */
export function mergeLiveTelemetryPreservingSnapshot(
  apiSnapshot: DashboardSnapshot | null,
  liveSupabase: LiveCoreTelemetry | null,
  previousSnapshot: DashboardSnapshot | null
): DashboardSnapshot | null {
  const safeApi =
    apiSnapshot && typeof apiSnapshot === "object" && "control" in apiSnapshot
      ? normalizeSnapshotShape(apiSnapshot)
      : null;
  const safePrev =
    previousSnapshot && typeof previousSnapshot === "object"
      ? normalizeSnapshotShape(previousSnapshot)
      : null;

  const prevConnected = safePrev?.storageMode === "SUPABASE_CONNECTED";
  const apiIsFallback = safeApi?.storageMode !== "SUPABASE_CONNECTED";

  const baseRaw =
    prevConnected && (!safeApi || apiIsFallback)
      ? safePrev
      : safeApi ?? safePrev ?? (liveSupabase ? createSafeInitialSnapshot() : null);

  if (!baseRaw) {
    return null;
  }

  const base = normalizeSnapshotShape(baseRaw);

  if (!liveSupabase) {
    if (prevConnected && safePrev) {
      return {
        ...base,
        storageMode: "SUPABASE_CONNECTED",
        control: safePrev.control,
        openPositions: safePrev.openPositions,
        tradeHistory: safePrev.tradeHistory,
        mkLessons: safePrev.mkLessons,
        signals:
          safeApi && safeApi.signals.length > 0 ? safeApi.signals : safePrev.signals,
        tasks: safeApi && safeApi.tasks.length > 0 ? safeApi.tasks : safePrev.tasks,
        logs: safeApi && safeApi.logs.length > 0 ? safeApi.logs : safePrev.logs,
      };
    }
    return base;
  }

  return {
    ...base,
    storageMode: "SUPABASE_CONNECTED",
    control: createDefaultControl({
      ...base.control,
      ...liveSupabase.control,
      balance: Number(liveSupabase.control?.balance ?? base.control.balance ?? 0),
      equity: Number(liveSupabase.control?.equity ?? base.control.equity ?? 0),
    }),
    openPositions: Array.isArray(liveSupabase.openPositions)
      ? liveSupabase.openPositions
      : base.openPositions,
    tradeHistory: Array.isArray(liveSupabase.tradeHistory)
      ? liveSupabase.tradeHistory
      : base.tradeHistory,
    mkLessons: Array.isArray(liveSupabase.mkLessons)
      ? liveSupabase.mkLessons
      : base.mkLessons,
  };
}
