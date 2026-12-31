import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { getMasterBrainOverview } from "@/lib/masterAiBrain";
import { getLastKnownGood } from "@/lib/resilienceEngine";
import type { MasterBrainOverview } from "@/types/system";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Read-Only MK Master AI Brain Research Coordinator Endpoint.
 * Protected by Owner Session Cookie; performs zero database mutations.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  const symbol = req.nextUrl.searchParams.get("symbol")?.trim().toUpperCase() || undefined;
  const force = req.nextUrl.searchParams.get("force") === "1";

  try {
    const overview = await getMasterBrainOverview(symbol, force);
    return NextResponse.json(overview);
  } catch (err) {
    console.error("[/api/brain/master] read-only coordinator error:", err);
    const lkgKey = `master_brain_overview:${symbol || "ALL"}_lkg`;
    const lkg =
      getLastKnownGood<MasterBrainOverview>(lkgKey) ||
      getLastKnownGood<MasterBrainOverview>("master_brain_overview:ALL_lkg");
    if (lkg) {
      return NextResponse.json({
        ...lkg.value,
        isStale: true,
        staleReason:
          err instanceof Error
            ? err.message
            : "Master AI Brain temporary DB timeout — showing last known good research",
        lastSyncedAt: lkg.syncedAt,
      });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Master AI Brain read-only coordinator unavailable",
      },
      { status: 503 }
    );
  }
}
