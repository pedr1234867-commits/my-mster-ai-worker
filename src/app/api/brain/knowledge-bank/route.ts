import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { runPermanentKnowledgeBank } from "@/lib/permanentKnowledgeBank";
import { createRecoverableMemoryBackup } from "@/lib/cognitiveMemory";
import type { KnowledgeCategory, KnowledgeVerificationTier } from "@/types/system";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const sp = req.nextUrl.searchParams;
    const tier = (sp.get("tier") || "ALL") as KnowledgeVerificationTier | "ALL";
    const category = (sp.get("category") || "ALL") as KnowledgeCategory | "ALL";
    const symbol = sp.get("symbol") || undefined;
    const search = sp.get("search") || undefined;
    const mode = sp.get("mode") === "OFFLINE_ONLY" ? "OFFLINE_ONLY" : "LIVE_PERSISTENT";
    const force = sp.get("force") === "1";
    const limitRaw = sp.get("limit");
    const limit = limitRaw ? Math.min(200, Math.max(5, Number(limitRaw) || 80)) : 80;

    const report = await runPermanentKnowledgeBank(
      { tier, category, symbol, search, mode, limit },
      {},
      force
    );

    return NextResponse.json(report, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[/api/brain/knowledge-bank GET] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Permanent Knowledge Bank read failed",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: "SYNC_FROM_BRAIN" | "VERIFY_INTEGRITY" | "CREATE_CHECKPOINT";
      symbol?: string;
    };
    const action = body.action || "SYNC_FROM_BRAIN";

    if (action === "SYNC_FROM_BRAIN" || action === "VERIFY_INTEGRITY") {
      const report = await runPermanentKnowledgeBank(
        { symbol: body.symbol, limit: 120 },
        {},
        action === "SYNC_FROM_BRAIN"
      );
      return NextResponse.json({
        ok: report.integrityAudit.allChecksumsVerified,
        action,
        report,
      });
    }

    if (action === "CREATE_CHECKPOINT") {
      const report = await runPermanentKnowledgeBank(
        { symbol: body.symbol, limit: 120 },
        {},
        true
      );
      const backup = await createRecoverableMemoryBackup(
        undefined,
        "RECOVERY_CHECKPOINT",
        `Phase 12 Knowledge Bank checkpoint (${report.counts.totalEntries} entries, ${report.counts.totalVersionRecords} versions).`
      );
      return NextResponse.json({
        ok: true,
        action,
        backup: backup.backup,
        report,
      });
    }

    return NextResponse.json(
      { error: `Unsupported Knowledge Bank action: ${action}` },
      { status: 400 }
    );
  } catch (err) {
    console.error("[/api/brain/knowledge-bank POST] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Permanent Knowledge Bank operation failed",
      },
      { status: 500 }
    );
  }
}
