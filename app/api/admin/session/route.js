import { NextResponse } from "next/server";
import {
  adminCookie, adminCredentials, createAdminSession, matchesAdminCredentials, sessionLifetime,
} from "../../../admin-session";
import { canOpenOwnerWorkspace, ownerWorkspaceCookie } from "../../../owner-workspace";

const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

function redirectTo(path) {
  return new NextResponse(null, { status: 303, headers: { ...headers, Location: path } });
}

export async function POST(request) {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  const host = request.headers.get("host");
  if (!origin || !["http:", "https:"].includes(origin.protocol) || origin.host !== host
      || request.headers.get("sec-fetch-site") === "cross-site") {
    return new NextResponse("Invalid origin.", { status: 403, headers });
  }
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
    return new NextResponse("Unsupported form.", { status: 415, headers });
  }
  const fields = await request.formData().catch(() => null);
  const { protocol, hostname } = origin;
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  const cookieOptions = { httpOnly: true, sameSite: "lax", secure: protocol === "https:" || !loopback, path: "/" };
  if (fields?.get("intent") === "workspace") {
    const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
    if (!(await canOpenOwnerWorkspace(token))) return new NextResponse(null, { status: 403, headers });
    const response = new NextResponse(null, { status: 204, headers });
    response.cookies.set(ownerWorkspaceCookie, token, cookieOptions);
    return response;
  }
  if (fields?.get("intent") === "close-workspace") {
    const response = new NextResponse(null, { status: 204, headers });
    response.cookies.set(ownerWorkspaceCookie, "", { ...cookieOptions, maxAge: 0 });
    return response;
  }
  if (fields?.get("intent") === "logout") {
    const response = redirectTo(request.cookies.has(ownerWorkspaceCookie) ? "/admin" : "/admin/login");
    response.cookies.set(adminCookie, "", { ...cookieOptions, maxAge: 0 });
    response.cookies.set(ownerWorkspaceCookie, "", { ...cookieOptions, maxAge: 0 });
    return response;
  }

  const credentials = adminCredentials();
  const username = fields?.get("username");
  const password = fields?.get("password");
  if (!credentials) return redirectTo("/admin/login");
  if (typeof username !== "string" || typeof password !== "string"
      || !matchesAdminCredentials({ username, password }, credentials)) {
    return redirectTo("/admin/login?error=credentials");
  }
  const response = redirectTo("/");
  response.cookies.set(adminCookie, createAdminSession(credentials), { ...cookieOptions, maxAge: sessionLifetime });
  return response;
}
