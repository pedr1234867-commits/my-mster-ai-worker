import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { retrieveRelevantMemories } from "@/lib/cognitiveMemory";
import { CognitiveAgentModule, LongTermMemoryCategory } from "@/types/system";

export const dynamic = "force-dynamic";
export const revalidate = 0;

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
    const timeframe = sp.get("timeframe")?.trim() || undefined;
    const sessionTag = sp.get("sessionTag")?.trim().toUpperCase() || undefined;
    const strategyName = sp.get("strategyName")?.trim() || undefined;
    const outcomeRaw = sp.get("outcome")?.trim().toUpperCase();
    const outcome =
      outcomeRaw === "WIN" || outcomeRaw === "LOSS" || outcomeRaw === "BREAKEVEN"
        ? outcomeRaw
        : undefined;
    const category = (sp.get("category")?.trim().toUpperCase() || undefined) as
      | LongTermMemoryCategory
      | undefined;
    const agentModule = (sp.get("agentModule")?.trim().toUpperCase() || undefined) as
      | CognitiveAgentModule
      | undefined;
    const limit = sp.get("limit") ? Number(sp.get("limit")) : 30;

    const result = await retrieveRelevantMemories({
      symbol,
      side,
      timeframe,
      sessionTag,
      strategyName,
      outcome,
      category,
      agentModule,
      limit: Number.isFinite(limit) ? limit : 30,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("[/api/memory/retrieve] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Memory retrieval failed" },
      { status: 500 }
    );
  }
}
