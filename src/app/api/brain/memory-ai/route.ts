import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { runMemoryAiResearch } from "@/lib/memoryAi";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * PHASE 3 — ADVANCED MEMORY AI Read-Only Research Endpoint.
 * Strictly read-only over Phase 1 historical memory; protected by Owner Session Cookie.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const sp = req.nextUrl.searchParams;
    const symbol = sp.get("symbol")?.trim().toUpperCase() || undefined;
    const sideRaw = sp.get("side")?.trim().toUpperCase();
    const side = sideRaw === "BUY" || sideRaw === "SELL" ? sideRaw : undefined;
    const outcomeRaw = sp.get("outcome")?.trim().toUpperCase();
    const outcome =
      outcomeRaw === "WIN" || outcomeRaw === "LOSS" || outcomeRaw === "BREAKEVEN"
        ? outcomeRaw
        : undefined;
    const sessionTag = sp.get("sessionTag")?.trim().toUpperCase() || undefined;
    const strategyName = sp.get("strategyName")?.trim() || undefined;
    const focusTicketRaw = sp.get("focusTicket");
    const focusTicket =
      focusTicketRaw && Number.isFinite(Number(focusTicketRaw))
        ? Number(focusTicketRaw)
        : undefined;
    const limitRaw = sp.get("limit");
    const limit =
      limitRaw && Number.isFinite(Number(limitRaw)) ? Number(limitRaw) : 25;

    const report = await runMemoryAiResearch({
      symbol,
      side,
      outcome,
      sessionTag,
      strategyName,
      focusTicket,
      limit,
    });

    return NextResponse.json(report);
  } catch (err) {
    console.error("[/api/brain/memory-ai] read-only error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Memory AI read-only research service unavailable",
      },
      { status: 500 }
    );
  }
}
