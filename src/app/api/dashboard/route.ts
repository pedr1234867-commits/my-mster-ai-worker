import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { getDashboardSnapshot } from "@/lib/store";
import { runFullMarketAnalysisScan } from "@/lib/marketAnalysis";
import { saveGeneratedSignals, appendWorkerLog } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  let snapshot = await getDashboardSnapshot();

  // Seed initial live AI analysis signals on first boot so the Owner sees fresh multi-TF calculations immediately
  if (snapshot.signals.length === 0) {
    const scan = await runFullMarketAnalysisScan();
    await saveGeneratedSignals(scan.signals);
    await appendWorkerLog(
      "AI_BRAIN",
      "SIGNAL",
      `Initial 15m/1h EMA 20/50/200 + RSI + ATR scan complete across XAUUSD, EURUSD, GBPUSD, BTCUSD (${scan.actionableCount} actionable 1:2 RR setups).`,
      { actionableCount: scan.actionableCount, feeds: scan.feedSources }
    );
    snapshot = await getDashboardSnapshot();
  }

  return NextResponse.json(snapshot);
}
