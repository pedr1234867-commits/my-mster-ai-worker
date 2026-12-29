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

/**
 * Non-destructive telemetry merge:
 * - Real Supabase live Exness MT5 state (`balance`, `equity`, `openPositions`,
 *   `tradeHistory`, `mkLessons`) takes precedence and is never overwritten by
 *   stale or empty fallback snapshots.
 * - Never auto-pauses or flips `ai_worker_running` to `false` due to transient
 *   API/Supabase timeouts, heartbeat latency, or page reload fallbacks.
 */
export function mergeLiveTelemetryPreservingSnapshot(
  apiSnapshot: DashboardSnapshot | null,
  liveSupabase: LiveCoreTelemetry | null,
  previousSnapshot: DashboardSnapshot | null
): DashboardSnapshot | null {
  const prevConnected = previousSnapshot?.storageMode === "SUPABASE_CONNECTED";
  const apiIsFallback = apiSnapshot?.storageMode !== "SUPABASE_CONNECTED";

  const base =
    prevConnected && (!apiSnapshot || apiIsFallback)
      ? previousSnapshot
      : apiSnapshot ?? previousSnapshot;

  if (!base) {
    return null;
  }

  if (!liveSupabase) {
    if (prevConnected && previousSnapshot) {
      return {
        ...base,
        storageMode: "SUPABASE_CONNECTED",
        control: previousSnapshot.control,
        openPositions: previousSnapshot.openPositions,
        tradeHistory: previousSnapshot.tradeHistory,
        mkLessons: previousSnapshot.mkLessons,
        signals:
          apiSnapshot && apiSnapshot.signals.length > 0
            ? apiSnapshot.signals
            : previousSnapshot.signals,
        tasks:
          apiSnapshot && apiSnapshot.tasks.length > 0
            ? apiSnapshot.tasks
            : previousSnapshot.tasks,
        logs:
          apiSnapshot && apiSnapshot.logs.length > 0
            ? apiSnapshot.logs
            : previousSnapshot.logs,
      };
    }
    return base;
  }

  return {
    ...base,
    storageMode: "SUPABASE_CONNECTED",
    control: {
      ...liveSupabase.control,
      balance: Number(liveSupabase.control.balance ?? base.control.balance ?? 0),
      equity: Number(liveSupabase.control.equity ?? base.control.equity ?? 0),
    },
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
