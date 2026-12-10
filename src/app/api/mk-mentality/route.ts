import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import {
  appendWorkerLog,
  createCustomMkMentalityRule,
  getDashboardSnapshot,
  toggleMkMentalityRule,
} from "@/lib/store";

export const dynamic = "force-dynamic";

function isOwnerAuthed(req: NextRequest): boolean {
  return verifySessionTokenValue(req.cookies.get(OWNER_COOKIE_NAME)?.value);
}

export async function GET(req: NextRequest) {
  if (!isOwnerAuthed(req)) {
    return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  }

  const snapshot = await getDashboardSnapshot();
  return NextResponse.json({
    ok: true,
    lessons: snapshot.mkLessons,
    activeRulesCount: snapshot.mkLessons.filter(
      (l) => l.is_active_rule && l.result === "LOSS"
    ).length,
  });
}

export async function PATCH(req: NextRequest) {
  if (!isOwnerAuthed(req)) {
    return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const isActive = Boolean(body.is_active_rule);

  if (!id) {
    return NextResponse.json({ error: "Lesson id is required." }, { status: 400 });
  }

  const updated = await toggleMkMentalityRule(id, isActive);
  if (!updated) {
    return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  }

  await appendWorkerLog(
    "MK_MENTALITY",
    "INFO",
    `Owner ${isActive ? "ARMED" : "DISARMED"} Mk Mentality rule [${updated.mistake_signature}] for ${updated.symbol}.`,
    { id: updated.id, is_active_rule: isActive }
  );

  return NextResponse.json({ ok: true, lesson: updated });
}

export async function POST(req: NextRequest) {
  if (!isOwnerAuthed(req)) {
    return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const symbol = String(body.symbol || "XAUUSD").toUpperCase();
  const side = body.side === "SELL" ? "SELL" : "BUY";
  const mistakeSignature = String(
    body.mistake_signature || "COUNTER_TREND_WEAK_RSI"
  ).toUpperCase();
  const reasonWhy = String(
    body.reason_why || "Manual Owner Mk Mentality guardrail rule."
  );
  const futureRule = String(
    body.future_rule ||
      `Block ${symbol} ${side} entries matching ${mistakeSignature}.`
  );

  const created = await createCustomMkMentalityRule({
    symbol,
    side,
    mistake_signature: mistakeSignature,
    reason_why: reasonWhy,
    future_rule: futureRule,
  });

  await appendWorkerLog(
    "MK_MENTALITY",
    "WARN",
    `New Mk Mentality Mistake-Prevention Rule armed: [${created.mistake_signature}] — ${created.future_rule}`,
    { id: created.id }
  );

  return NextResponse.json({ ok: true, lesson: created });
}
