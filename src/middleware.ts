import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge gate: bounce obviously signed-out requests to /login early.
 * This is a convenience only — every page, route handler and server action performs its own
 * authoritative session + permission check on the server.
 */
export function middleware(req: NextRequest) {
  if (!req.cookies.get("ncs_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*"] };
