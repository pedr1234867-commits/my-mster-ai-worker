import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { runMetaLearningAiAudit } from "@/lib/metaLearningAi";
import { invalidateCachePrefixes } from "@/lib/resilienceEngine";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * PHASE 10 — ADVANCED META-LEARNING AI Read-Only Research Quality Audit Endpoint.
 * Protected by Owner Session Cookie.
 * Performs ZERO database writes, NEVER modifies rules/weights, and NEVER emits trading signals.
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
      seedRaw && Number.isFinite(Number(seedRaw)) ? Number(seedRaw) : 10100;
    const force = sp.get("force") === "1";

    if (force) {
      invalidateCachePrefixes(["meta_learning_ai:"]);
    }

    const report = await runMetaLearningAiAudit({
      symbol,
      researchMode,
      syntheticSeed,
      limit: 200,
    });

    return NextResponse.json(report);
  } catch (err) {
    console.error("[/api/brain/meta-learning] read-only audit error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Meta-Learning AI read-only audit unavailable",
      },
      { status: 500 }
    );
  }
}
