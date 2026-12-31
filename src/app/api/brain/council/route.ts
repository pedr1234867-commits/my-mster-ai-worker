import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { runAiCouncilDeliberation } from "@/lib/aiCouncil";
import { invalidateCachePrefixes } from "@/lib/resilienceEngine";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * PHASE 9 — ADVANCED AI COUNCIL Multi-Agent Read-Only Deliberation Endpoint.
 * Protected by Owner Session Cookie.
 * Performs ZERO database writes and NEVER emits actionable signals or modifies rules.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const sp = req.nextUrl.searchParams;
    const symbol = sp.get("symbol")?.trim().toUpperCase() || undefined;
    const modeParam = sp.get("mode")?.trim().toUpperCase();
    const researchMode =
      modeParam === "OFFLINE_SYNTHETIC_ONLY"
        ? "OFFLINE_SYNTHETIC_ONLY"
        : "LIVE_AND_SYNTHETIC";
    const seedRaw = sp.get("seed");
    const syntheticSeed =
      seedRaw && Number.isFinite(Number(seedRaw)) ? Number(seedRaw) : 9090;
    const force = sp.get("force") === "1";

    if (force) {
      invalidateCachePrefixes(["ai_council:"]);
    }

    const report = await runAiCouncilDeliberation({
      symbol,
      researchMode,
      syntheticSeed,
      limit: 200,
    });

    return NextResponse.json(report);
  } catch (err) {
    console.error("[/api/brain/council] read-only deliberation error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "AI Council read-only deliberation unavailable",
      },
      { status: 500 }
    );
  }
}
