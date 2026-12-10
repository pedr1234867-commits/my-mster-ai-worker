import { NextRequest, NextResponse } from "next/server";

const OWNER_COOKIE_NAME = "exness_owner_vault_session";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow public auth endpoints, cron endpoints (verified inside route via CRON_SECRET), and static assets
  if (
    pathname === "/" ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/worker/analyze") ||
    pathname.startsWith("/api/tasks/cron") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  // Block any unauthenticated API or sub-route access before hitting handlers
  const hasSessionCookie = Boolean(req.cookies.get(OWNER_COOKIE_NAME)?.value);
  if (!hasSessionCookie) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "STRICT_OWNER_LOCK: Unauthorized request blocked." },
        { status: 401 }
      );
    }
    return NextResponse.redirect(new URL("/", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
