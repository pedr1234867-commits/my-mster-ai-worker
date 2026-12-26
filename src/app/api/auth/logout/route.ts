import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME } from "@/lib/security";
import { appendWorkerLog } from "@/lib/store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    await Promise.race([
      appendWorkerLog("SECURITY", "INFO", "Owner locked Command Center session manually."),
      new Promise<void>((resolve) => setTimeout(resolve, 1000)),
    ]);
  } catch {
    // Non-blocking
  }
  const isHttps =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";
  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: OWNER_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });
  return res;
}
