import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { runStrategyResearchAi } from "@/lib/strategyResearchAi";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * PHASE 6 — STRATEGY RESEARCH AI Read-Only Educational Endpoint.
 * Protected by Owner Cookie; supports `mode=offline_synthetic` for zero-DB synthetic benchmarking.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const sp = req.nextUrl.searchParams;
    const symbol = sp.get("symbol")?.trim().toUpperCase() || undefined;
    const strategy = sp.get("strategy")?.trim() || undefined;
    const modeRaw = sp.get("mode")?.trim().toLowerCase();
    const researchMode =
      modeRaw === "offline_synthetic"
        ? ("OFFLINE_SYNTHETIC_ONLY" as const)
        : ("LIVE_AND_SYNTHETIC" as const);
    const seedRaw = sp.get("seed");
    const syntheticSeed =
      seedRaw && Number.isFinite(Number(seedRaw)) ? Number(seedRaw) : 2026;
    const limitRaw = sp.get("limit");
    const limit =
      limitRaw && Number.isFinite(Number(limitRaw)) ? Number(limitRaw) : 200;

    const report = await runStrategyResearchAi({
      symbol,
      strategy,
      researchMode,
      syntheticSeed,
      limit,
    });

    return NextResponse.json(report);
  } catch (err) {
    console.error("[/api/brain/strategy-research] read-only error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Strategy Research AI read-only service unavailable",
      },
      { status: 500 }
    );
  }
}
