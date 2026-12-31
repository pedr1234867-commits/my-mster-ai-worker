import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { runCriticAiAudit } from "@/lib/criticAi";
import type { CriticTargetModule } from "@/types/system";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * PHASE 5 — ADVANCED CRITIC AI Read-Only Endpoint.
 * Strictly historical research audit & simulation critique; protected by Owner Cookie.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const sp = req.nextUrl.searchParams;
    const symbol = sp.get("symbol")?.trim().toUpperCase() || undefined;
    const modRaw = sp.get("targetModule")?.trim().toUpperCase();
    const targetModule: CriticTargetModule | undefined =
      modRaw === "MASTER_AI_BRAIN" ||
      modRaw === "MEMORY_AI" ||
      modRaw === "MARKET_RESEARCH_AI" ||
      modRaw === "OFFLINE_SIMULATIONS"
        ? modRaw
        : undefined;
    const limitRaw = sp.get("limit");
    const limit =
      limitRaw && Number.isFinite(Number(limitRaw)) ? Number(limitRaw) : 200;

    const report = await runCriticAiAudit({
      symbol,
      targetModule,
      limit,
    });

    return NextResponse.json(report);
  } catch (err) {
    console.error("[/api/brain/critic] read-only error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Critic AI read-only audit service unavailable",
      },
      { status: 500 }
    );
  }
}
