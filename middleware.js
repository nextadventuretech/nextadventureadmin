import { NextResponse } from "next/server";
import { adminCookie, adminCredentials, validAdminSession } from "./app/admin-session";

export async function middleware(request) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
  };
  if (["/booking", "/api/booking"].includes(request.nextUrl.pathname)) {
    return NextResponse.next({ headers: { ...headers, "Referrer-Policy": "no-referrer" } });
  }
  const path = request.nextUrl.pathname;
  if (["/admin", "/staff", "/admin/login", "/api/admin/session", "/api/admin/accounts"].includes(path)) {
    return NextResponse.next({ headers });
  }
  const credentials = adminCredentials();
  const session = request.cookies.get(adminCookie)?.value;
  if (!validAdminSession(session, credentials)) {
    if (request.method === "GET" && ["/", "/workspace.html", "/admin/accounts"].includes(path)) {
      const host = request.headers.get("host");
      const origin = URL.parse(`${request.nextUrl.protocol}//${host}`);
      const base = origin?.host === host && !origin.username && !origin.password
        ? origin.origin : request.nextUrl.origin;
      return NextResponse.redirect(new URL("/admin/login", base), { headers });
    }
    return new NextResponse("Authentication required.", { status: credentials ? 401 : 503, headers });
  }

  return NextResponse.next({ headers });
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image).*)"],
};
