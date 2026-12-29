import { NextRequest, NextResponse } from "next/server";
import { createSafeInitialSnapshot } from "@/lib/dataProtection";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import {
  appendWorkerLog,
  getDashboardSnapshot,
  saveGeneratedSignals,
} from "@/lib/store";
import { runFullMarketAnalysisScan } from "@/lib/marketAnalysis";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    let snapshot = await getDashboardSnapshot();

    // Seed initial live AI analysis signals on first boot only when connected to storage
    // and bounded by a tight timeout so /api/dashboard never stalls right after Owner Login.
    if (Array.isArray(snapshot?.signals) && snapshot.signals.length === 0) {
      try {
        const scan = await Promise.race([
          runFullMarketAnalysisScan(snapshot.tradeHistory ?? []),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
        ]);
        if (scan && snapshot.storageMode === "SUPABASE_CONNECTED") {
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
          snapshot = await getDashboardSnapshot();
        }
      } catch {
        // Never block dashboard load if market scan or logging times out
      }
    }

    return NextResponse.json(snapshot ?? createSafeInitialSnapshot());
  } catch (err) {
    console.error("[/api/dashboard] unexpected error:", err);
    return NextResponse.json(createSafeInitialSnapshot(), { status: 200 });
  }
}
