import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { runSimulationAi } from "@/lib/simulationAi";
import type { SimulationRegimeKind } from "@/types/system";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * PHASE 7 — ADVANCED SIMULATION AI Offline Synthetic Endpoint.
 * Strictly isolated synthetic Monte Carlo & stress simulation; ZERO Supabase queries.
 * Protected by Owner Cookie.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const sp = req.nextUrl.searchParams;
    const seedRaw = sp.get("seed");
    const seed =
      seedRaw && Number.isFinite(Number(seedRaw)) ? Number(seedRaw) : 2026;
    const tradesRaw = sp.get("trades");
    const tradesPerRegime =
      tradesRaw && Number.isFinite(Number(tradesRaw)) ? Number(tradesRaw) : 60;
    const runsRaw = sp.get("runs");
    const monteCarloRuns =
      runsRaw && Number.isFinite(Number(runsRaw)) ? Number(runsRaw) : 300;
    const regRaw = sp.get("regime")?.trim().toUpperCase();
    const focusRegime: SimulationRegimeKind | "ALL" =
      regRaw === "TRENDING" ||
      regRaw === "RANGING" ||
      regRaw === "VOLATILE" ||
      regRaw === "UNCERTAIN"
        ? regRaw
        : "ALL";

    const report = await runSimulationAi({
      seed,
      tradesPerRegime,
      monteCarloRuns,
      focusRegime,
    });

    return NextResponse.json(report);
  } catch (err) {
    console.error("[/api/brain/simulation] offline simulation error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Simulation AI offline engine failed",
      },
      { status: 500 }
    );
  }
}
