import { NextResponse } from "next/server";
import { adminCookie } from "../../../admin-session";
import { canOpenOwnerWorkspace, ownerWorkspaceCookie, workspaceMembership, workspaceModeCookie } from "../../../owner-workspace";
import { permitsWorkspaceModule } from "../../../scoped-workspace";
import { accountModules } from "../../../staff/roles";

const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

function redirectTo(path) {
  return new NextResponse(null, { status: 303, headers: { ...headers, Location: path } });
}

export async function POST(request) {
  const source = request.headers.get("origin") ?? "";
  const origin = URL.canParse(source) ? new URL(source) : null;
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
  if (fields?.get("intent") === "open-session") {
    const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
    const membership = await workspaceMembership(token);
    const modules = membership ? accountModules(membership) : [];
    if (!modules.length) return new NextResponse(null, { status: 403, headers });
    const response = NextResponse.json({ role: membership.role, modules }, { headers });
    response.cookies.set(ownerWorkspaceCookie, token, cookieOptions);
    response.cookies.set(workspaceModeCookie, membership.role === "owner" ? "owner" : "staff", cookieOptions);
    response.cookies.set(adminCookie, "", { ...cookieOptions, maxAge: 0 });
    return response;
  }
  if (fields?.get("intent") === "workspace") {
    const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
    const scope = fields.get("scope");
    if (!(scope ? await permitsWorkspaceModule(token, scope) : await canOpenOwnerWorkspace(token))) {
      return new NextResponse(null, { status: 403, headers });
    }
    const response = new NextResponse(null, { status: 204, headers });
    response.cookies.set(ownerWorkspaceCookie, token, cookieOptions);
    response.cookies.set(workspaceModeCookie, scope ? "staff" : "owner", cookieOptions);
    return response;
  }
  if (fields?.get("intent") === "close-workspace") {
    const response = new NextResponse(null, { status: 204, headers });
    response.cookies.set(ownerWorkspaceCookie, "", { ...cookieOptions, maxAge: 0 });
    response.cookies.set(workspaceModeCookie, "", { ...cookieOptions, maxAge: 0 });
    return response;
  }
  if (fields?.get("intent") === "logout") {
    const response = redirectTo("/login?signedOut=1");
    response.cookies.set(adminCookie, "", { ...cookieOptions, maxAge: 0 });
    response.cookies.set(ownerWorkspaceCookie, "", { ...cookieOptions, maxAge: 0 });
    response.cookies.set(workspaceModeCookie, "", { ...cookieOptions, maxAge: 0 });
    return response;
  }

  return redirectTo("/login");
}
