import { NextRequest, NextResponse } from "next/server";
import {
  createOwnerSessionToken,
  OWNER_COOKIE_NAME,
  verifyOwnerCredentials,
} from "@/lib/security";
import { appendWorkerLog } from "@/lib/store";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      pin?: string;
    };

    const email = body.email || "";
    const password = body.password || "";
    const pin = body.pin || "";

    if (!email || !password || !pin) {
      return NextResponse.json(
        { error: "Owner Email, Password, and Master PIN are all required." },
        { status: 400 }
      );
    }

    const valid = verifyOwnerCredentials(email, password, pin);
    if (!valid) {
      await appendWorkerLog(
        "SECURITY",
        "WARN",
        "Blocked unauthorized login attempt at Private Owner Gate.",
        { attemptedEmail: email.slice(0, 40) }
      );
      return NextResponse.json(
        { error: "ACCESS DENIED: Invalid Owner Credentials or Master PIN." },
        { status: 401 }
      );
    }

    const token = createOwnerSessionToken();
    await appendWorkerLog(
      "SECURITY",
      "INFO",
      "Owner authenticated via Private Login + Master PIN.",
      { mode: "OWNER_ONLY_LOCKED" }
    );

    const res = NextResponse.json({ ok: true, ownerLocked: true, demoModeLocked: true });
    res.cookies.set({
      name: OWNER_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Malformed authentication payload." }, { status: 400 });
  }
}
