import { NextResponse, type NextRequest } from "next/server";

// Cheap optimistic gate only (cookie present). Real authorisation happens
// server-side in requireRole() — never rely on this file alone.
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("cmf_session");
  if (!hasSession) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/dashboard/:path*"] };
