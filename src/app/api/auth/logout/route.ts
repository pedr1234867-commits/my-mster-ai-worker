import { NextResponse } from "next/server";
import { OWNER_COOKIE_NAME } from "@/lib/security";
import { appendWorkerLog } from "@/lib/store";

export async function POST() {
  await appendWorkerLog("SECURITY", "INFO", "Owner locked Command Center session manually.");
  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: OWNER_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
