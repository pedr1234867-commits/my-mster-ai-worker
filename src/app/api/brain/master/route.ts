import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { getMasterBrainOverview } from "@/lib/masterAiBrain";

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

  try {
    const symbol = req.nextUrl.searchParams.get("symbol")?.trim().toUpperCase() || undefined;
    const overview = await getMasterBrainOverview(symbol);
    return NextResponse.json(overview);
  } catch (err) {
    console.error("[/api/brain/master] read-only coordinator error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Master AI Brain read-only coordinator unavailable",
      },
      { status: 500 }
    );
  }
}
