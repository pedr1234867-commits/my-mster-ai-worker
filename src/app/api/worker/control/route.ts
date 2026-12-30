import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { setWorkerRunningState, triggerEmergencyCloseAll } from "@/lib/store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: "TOGGLE_WORKER" | "EMERGENCY_CLOSE_ALL";
      running?: boolean;
    };

    if (body.action === "EMERGENCY_CLOSE_ALL") {
      const outcome = await triggerEmergencyCloseAll();
      return NextResponse.json({
        ok: true,
        action: "EMERGENCY_CLOSE_ALL",
        closedCount: outcome.closedCount,
        control: outcome.control,
      });
    }

    if (body.action === "TOGGLE_WORKER" && typeof body.running === "boolean") {
      const control = await setWorkerRunningState(body.running);
      return NextResponse.json({
        ok: true,
        action: "TOGGLE_WORKER",
        control,
      });
    }

    return NextResponse.json({ error: "Unsupported control action." }, { status: 400 });
  } catch (err) {
    console.error("[/api/worker/control] unexpected error:", err);
    return NextResponse.json(
      { ok: false, error: "Control action fell back safely without pausing worker." },
      { status: 200 }
    );
  }
}
