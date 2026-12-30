import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { getMemoryHealthReport } from "@/lib/cognitiveMemory";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const report = await getMemoryHealthReport();
    return NextResponse.json(report);
  } catch (err) {
    console.error("[/api/memory/health] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to inspect memory health" },
      { status: 500 }
    );
  }
}
