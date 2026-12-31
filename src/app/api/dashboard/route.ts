import { NextRequest, NextResponse } from "next/server";
import { createSafeInitialSnapshot } from "@/lib/dataProtection";
import { getLastKnownGood } from "@/lib/resilienceEngine";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import {
  appendWorkerLog,
  getDashboardSnapshot,
  saveGeneratedSignals,
} from "@/lib/store";
import { runFullMarketAnalysisScan } from "@/lib/marketAnalysis";
import type { DashboardSnapshot } from "@/types/system";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const force = req.nextUrl.searchParams.get("force") === "1";
    let snapshot = await getDashboardSnapshot(force);

    // Seed initial live AI analysis signals on first boot only when connected and NOT stale
    if (
      !snapshot?.isStale &&
      snapshot.storageMode === "SUPABASE_CONNECTED" &&
      Array.isArray(snapshot?.signals) &&
      snapshot.signals.length === 0
    ) {
      try {
        const scan = await Promise.race([
          runFullMarketAnalysisScan(snapshot.tradeHistory ?? []),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
        ]);
        if (scan) {
          await Promise.race([
            (async () => {
              await saveGeneratedSignals(scan.signals);
              await appendWorkerLog(
                "AI_BRAIN",
                "SIGNAL",
                `Initial 15m/1h EMA 20/50/200 + RSI + ATR scan complete across XAUUSD, EURUSD, GBPUSD, BTCUSD (${scan.actionableCount} actionable 1:2 RR setups).`,
                { actionableCount: scan.actionableCount, feeds: scan.feedSources }
              );
            })(),
            new Promise<void>((resolve) => setTimeout(resolve, 2000)),
          ]);
          snapshot = await getDashboardSnapshot(true);
        }
      } catch {
        // Never block dashboard load if market scan or logging times out
      }
    }

    return NextResponse.json(snapshot ?? createSafeInitialSnapshot());
  } catch (err) {
    console.error("[/api/dashboard] unexpected error:", err);
    const lkg = getLastKnownGood<DashboardSnapshot>("dashboard_snapshot_lkg");
    if (lkg) {
      return NextResponse.json(
        {
          ...lkg.value,
          isStale: true,
          staleReason: err instanceof Error ? err.message : "Dashboard API temporary outage",
          lastSyncedAt: lkg.syncedAt,
        },
        { status: 200 }
      );
    }
    return NextResponse.json(
      {
        ...createSafeInitialSnapshot(),
        isStale: true,
        staleReason: err instanceof Error ? err.message : "Dashboard API temporary outage",
      },
      { status: 200 }
    );
  }
}
