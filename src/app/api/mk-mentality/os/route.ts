import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { addSimpleProduct, getMkOsSnapshot, patchMkOsItem, quickAddMkEntry } from "@/lib/mkOperatingSystem";
import { invalidateCachePrefixes } from "@/lib/resilienceEngine";

export const dynamic = "force-dynamic";

function authorized(req: NextRequest) {
  return verifySessionTokenValue(req.cookies.get(OWNER_COOKIE_NAME)?.value);
}
function fail(error: unknown) {
  const message = error instanceof Error ? error.message : "Supabase request failed.";
  const missingConfig = message.startsWith("SUPABASE_NOT_CONFIGURED");
  return NextResponse.json({ error: message, storageMode: "SUPABASE_REQUIRED" }, { status: missingConfig ? 503 : 502 });
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  try { return NextResponse.json({ ok: true, ...(await getMkOsSnapshot()) }); }
  catch (error) { return fail(error); }
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  try {
    const body = await req.json();
    if (body.action === "QUICK_ADD") {
      const created = await quickAddMkEntry(String(body.text || ""));
      invalidateCachePrefixes(["mk_os_snapshot"]);
      return NextResponse.json({ ok: true, created, ...(await getMkOsSnapshot()) });
    }
    if (body.action === "ADD_PRODUCT") {
      const product_name = String(body.product_name || "").trim();
      if (!product_name) return NextResponse.json({ error: "Product name is required." }, { status: 400 });
      const created = await addSimpleProduct({
        product_name,
        product_link: String(body.product_link || ""),
        landed_cost: Math.max(0, Number(body.landed_cost) || 0),
        selling_price: Math.max(0, Number(body.selling_price) || 0),
        ads_fees_total: Math.max(0, Number(body.ads_fees_total) || 0),
      });
      invalidateCachePrefixes(["mk_os_snapshot"]);
      return NextResponse.json({ ok: true, created, ...(await getMkOsSnapshot()) });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) { return fail(error); }
}

export async function PATCH(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  try {
    const body = await req.json();
    if (body.target !== "TASK" && body.target !== "PRODUCT") return NextResponse.json({ error: "Invalid target." }, { status: 400 });
    await patchMkOsItem(body.target, String(body.id || ""), body.patch || {});
    invalidateCachePrefixes(["mk_os_snapshot"]);
    return NextResponse.json({ ok: true, ...(await getMkOsSnapshot()) });
  } catch (error) { return fail(error); }
}
