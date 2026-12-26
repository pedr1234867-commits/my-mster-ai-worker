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

export const DATA_PROTECTION_POLICY = {
  neverTruncateOrSeedOnLoadBuildDeploy: true,
  neverInjectSimulatedTradesOrRules: true,
  preserveLiveExnessMt5SupabaseSync: true,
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
 * Ensures real Supabase live Exness MT5 state (`balance`, `equity`, `openPositions`,
 * `tradeHistory`, `mkLessons`) takes precedence and is never overwritten by stale
 * or empty fallback snapshots.
 */
export function mergeLiveTelemetryPreservingSnapshot(
  apiSnapshot: DashboardSnapshot | null,
  liveSupabase: LiveCoreTelemetry | null,
  previousSnapshot: DashboardSnapshot | null
): DashboardSnapshot | null {
  const base = apiSnapshot ?? previousSnapshot;
  if (!base) {
    return null;
  }

  if (!liveSupabase) {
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
