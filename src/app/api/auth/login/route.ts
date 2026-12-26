import { NextRequest, NextResponse } from "next/server";
import {
  createOwnerSessionToken,
  OWNER_COOKIE_NAME,
  verifyOwnerCredentials,
} from "@/lib/security";
import { appendWorkerLog } from "@/lib/store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function logSecurityEventBestEffort(
  level: "INFO" | "WARN",
  message: string,
  metadata: Record<string, unknown>
): Promise<void> {
  try {
    await Promise.race([
      appendWorkerLog("SECURITY", level, message, metadata),
      new Promise<void>((resolve) => setTimeout(resolve, 1200)),
    ]);
  } catch {
    // Never block owner login if Supabase logging is slow or unavailable
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      pin?: string;
    };

    const email = (body.email || "").trim();
    const password = body.password || "";
    const pin = (body.pin || "").trim();

    if (!email || !password || !pin) {
      return NextResponse.json(
        { error: "Owner Email, Password, and Master PIN are all required." },
        { status: 400 }
      );
    }

    const valid = verifyOwnerCredentials(email, password, pin);
    if (!valid) {
      await logSecurityEventBestEffort(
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
    await logSecurityEventBestEffort(
      "INFO",
      "Owner authenticated via Private Login + Master PIN.",
      { mode: "OWNER_ONLY_LOCKED", email: email.toLowerCase() }
    );

    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";

    const res = NextResponse.json({
      ok: true,
      ownerLocked: true,
      demoModeLocked: true,
    });
    res.cookies.set({
      name: OWNER_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Malformed authentication payload." },
      { status: 400 }
    );
  }
}
