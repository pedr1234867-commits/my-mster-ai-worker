import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import {
  createRecoverableMemoryBackup,
  getMemoryHealthReport,
  recoverMissingFromBackup,
  verifyMemoryBackup,
} from "@/lib/cognitiveMemory";
import { BackupType } from "@/types/system";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const exportNow = req.nextUrl.searchParams.get("export") === "1";
    if (exportNow) {
      const created = await createRecoverableMemoryBackup(
        req.nextUrl.searchParams.get("label") || undefined,
        "MANUAL_EXPORT",
        "Owner manual JSON export from Memory & Data Protection Vault"
      );
      return new NextResponse(
        JSON.stringify(
          {
            backup: created.backup,
            payload: created.payload,
          },
          null,
          2
        ),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Disposition": `attachment; filename="${created.backup.backup_label}.json"`,
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const report = await getMemoryHealthReport();
    return NextResponse.json({
      backups: report.recentBackups,
      latestBackup: report.latestBackup,
      writeAccessMode: report.writeAccessMode,
    });
  } catch (err) {
    console.error("[/api/memory/backup GET] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backup listing/export failed" },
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
      action?: "CREATE" | "VERIFY" | "RECOVER_DRY_RUN" | "RECOVER_MISSING";
      label?: string;
      backupType?: BackupType;
      notes?: string;
      backupId?: string;
    };

    const action = body.action || "CREATE";

    if (action === "CREATE") {
      const created = await createRecoverableMemoryBackup(
        body.label,
        body.backupType || "MANUAL_EXPORT",
        body.notes || ""
      );
      return NextResponse.json({
        ok: true,
        action,
        backup: created.backup,
        localFilePath: created.localFilePath,
        storedInSupabase: created.storedInSupabase,
      });
    }

    if (action === "VERIFY") {
      if (!body.backupId) {
        return NextResponse.json({ error: "backupId is required for VERIFY" }, { status: 400 });
      }
      const verification = await verifyMemoryBackup(body.backupId);
      return NextResponse.json({ ok: verification.valid, action, ...verification });
    }

    if (action === "RECOVER_DRY_RUN" || action === "RECOVER_MISSING") {
      if (!body.backupId) {
        return NextResponse.json({ error: "backupId is required for recovery" }, { status: 400 });
      }
      const dryRun = action === "RECOVER_DRY_RUN";
      const result = await recoverMissingFromBackup(body.backupId, dryRun);
      return NextResponse.json({ action, ...result });
    }

    return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (err) {
    console.error("[/api/memory/backup POST] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backup operation failed" },
      { status: 500 }
    );
  }
}
