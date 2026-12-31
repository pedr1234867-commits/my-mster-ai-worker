import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { runIndependentValidationAi } from "@/lib/independentValidationAi";
import { invalidateCachePrefixes } from "@/lib/resilienceEngine";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * PHASE 11 — ADVANCED INDEPENDENT VALIDATION AI Read-Only Blind Verification Endpoint.
 * Protected by Owner Session Cookie.
 * Explicitly independent from AI Council consensus; performs ZERO database writes.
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
      seedRaw && Number.isFinite(Number(seedRaw)) ? Number(seedRaw) : 11100;
    const force = sp.get("force") === "1";

    if (force) {
      invalidateCachePrefixes(["independent_validation_ai:"]);
    }

    const report = await runIndependentValidationAi({
      symbol,
      researchMode,
      syntheticSeed,
      limit: 200,
    });

    return NextResponse.json(report);
  } catch (err) {
    console.error("[/api/brain/validation] read-only audit error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Independent Validation AI read-only audit unavailable",
      },
      { status: 500 }
    );
  }
}
