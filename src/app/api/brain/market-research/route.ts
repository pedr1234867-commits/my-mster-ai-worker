import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { runMarketResearchAi } from "@/lib/marketResearchAi";
import type { MarketRegimeType } from "@/types/system";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * PHASE 4 — MARKET RESEARCH AI Read-Only Endpoint.
 * Strictly historical research & isolated offline simulations; protected by Owner Cookie.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const sp = req.nextUrl.searchParams;
    const symbol = sp.get("symbol")?.trim().toUpperCase() || undefined;
    const regimeRaw = sp.get("regime")?.trim().toUpperCase();
    const regime: MarketRegimeType | undefined =
      regimeRaw === "TRENDING" ||
      regimeRaw === "RANGING" ||
      regimeRaw === "VOLATILE" ||
      regimeRaw === "UNCERTAIN"
        ? regimeRaw
        : undefined;
    const sessionTag = sp.get("sessionTag")?.trim().toUpperCase() || undefined;
    const limitRaw = sp.get("limit");
    const limit =
      limitRaw && Number.isFinite(Number(limitRaw)) ? Number(limitRaw) : 45;

    const report = await runMarketResearchAi({
      symbol,
      regime,
      sessionTag,
      limit,
    });

    return NextResponse.json(report);
  } catch (err) {
    console.error("[/api/brain/market-research] read-only error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Market Research AI read-only service unavailable",
      },
      { status: 500 }
    );
  }
}
