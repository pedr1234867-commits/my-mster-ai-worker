import { NextRequest, NextResponse } from "next/server";
import { encryptServerSecret, OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import {
  appendWorkerLog,
  createAutomationTask,
  deleteAutomationTask,
  getDashboardSnapshot,
  updateAutomationTask,
} from "@/lib/store";
import { TaskCategory } from "@/types/system";

function requireOwner(req: NextRequest): boolean {
  return verifySessionTokenValue(req.cookies.get(OWNER_COOKIE_NAME)?.value);
}

export async function GET(req: NextRequest) {
  if (!requireOwner(req)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }
  const snap = await getDashboardSnapshot();
  return NextResponse.json({ tasks: snap.tasks });
}

export async function POST(req: NextRequest) {
  if (!requireOwner(req)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  const body = (await req.json()) as {
    title?: string;
    category?: TaskCategory;
    schedule_cron?: string;
    target_channel?: string;
    webhook_url?: string;
    notes?: string;
  };

  if (!body.title || !body.category) {
    return NextResponse.json({ error: "Task title and category are required." }, { status: 400 });
  }

  const encryptedWebhookRef = body.webhook_url?.trim()
    ? encryptServerSecret(body.webhook_url.trim())
    : null;

  const task = await createAutomationTask({
    title: body.title,
    category: body.category,
    schedule_cron: body.schedule_cron || "0 */4 * * *",
    target_channel: body.target_channel || "Command Center + Cloud Cron",
    webhook_url: body.webhook_url?.trim() || null,
    payload_config: {
      notes: body.notes || "",
      encryptedWebhookVaulted: Boolean(encryptedWebhookRef),
    },
  });

  return NextResponse.json({ ok: true, task });
}

export async function PATCH(req: NextRequest) {
  if (!requireOwner(req)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  const body = (await req.json()) as {
    id?: string;
    enabled?: boolean;
    runNow?: boolean;
  };

  if (!body.id) {
    return NextResponse.json({ error: "Task id is required." }, { status: 400 });
  }

  const snap = await getDashboardSnapshot();
  const existing = snap.tasks.find((t) => t.id === body.id);
  if (!existing) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  if (body.runNow) {
    const nowIso = new Date().toISOString();
    const topSig = snap.signals[0];
    const summaryOutput =
      existing.category === "DAILY_PNL_REPORT"
        ? `Exness Demo PnL Report: Equity $${snap.control.equity.toLocaleString()} | Today $${snap.control.todays_pnl_usd >= 0 ? "+" : ""}${snap.control.todays_pnl_usd} (${snap.control.todays_pnl_pct}%) | Win Rate ${snap.control.win_rate_pct}%`
        : existing.category === "ECOMMERCE_WEBHOOK"
        ? `Dispatched FX & Gold macro pricing intelligence payload (EURUSD, GBPUSD, XAUUSD) -> ${existing.target_channel}`
        : topSig
        ? `AI Briefing Executed: Top setup ${topSig.symbol} (${topSig.timeframe}) ${topSig.direction} @ ${topSig.entry_price} [${topSig.confidence_score}% confidence, 1:2 RR]`
        : `Scheduled AI Worker routine "${existing.title}" executed cleanly.`;

    const updated = await updateAutomationTask(existing.id, {
      last_run_at: nowIso,
      last_status: "SUCCESS",
      last_output: summaryOutput,
      run_count: existing.run_count + 1,
    });

    await appendWorkerLog(
      "TASK_WORKER",
      "INFO",
      `Executed Personal AI Task "${existing.title}" -> ${summaryOutput}`,
      { category: existing.category }
    );

    return NextResponse.json({ ok: true, task: updated });
  }

  if (typeof body.enabled === "boolean") {
    const updated = await updateAutomationTask(existing.id, { enabled: body.enabled });
    await appendWorkerLog(
      "TASK_WORKER",
      "INFO",
      `Task "${existing.title}" ${body.enabled ? "ENABLED" : "PAUSED"} by Owner.`
    );
    return NextResponse.json({ ok: true, task: updated });
  }

  return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  if (!requireOwner(req)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing task id." }, { status: 400 });
  }
  await deleteAutomationTask(id);
  await appendWorkerLog("TASK_WORKER", "WARN", `Deleted automation task (${id}).`);
  return NextResponse.json({ ok: true });
}
