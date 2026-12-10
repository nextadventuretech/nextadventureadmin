import { NextResponse } from "next/server";
import { adminCookie, adminCredentials, validAdminSession } from "./app/admin-session";
import { canOpenOwnerWorkspace, ownerWorkspaceCookie } from "./app/owner-workspace";
import { permitsWorkspaceModule, scopedModules } from "./app/scoped-workspace";

const ownerWorkspacePaths = new Set([
  "/", "/workspace.html", "/admin/accounts", "/api/guest-links", "/api/admin/tour-prices",
]);
const workspaceAssets = new Set(["/workspace.css", "/workspace.js", "/workspace-xlsx.js"]);

export async function middleware(request) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
  };
  if (["/booking", "/api/booking", "/tracking", "/api/tracking"].includes(request.nextUrl.pathname)) {
    return NextResponse.next({ headers: { ...headers, "Referrer-Policy": "no-referrer" } });
  }
  const path = request.nextUrl.pathname;
  // These static files contain only the interface. The workspace and its data remain protected.
  if (workspaceAssets.has(path)) return NextResponse.next({ headers: { "X-Robots-Tag": "noindex" } });
  if (["/admin", "/staff", "/admin/login", "/api/admin/session", "/api/admin/accounts", "/api/admin/workspace",
    "/api/staff/shared-data", "/api/staff/module-workspace"].includes(path)) {
    return NextResponse.next({ headers });
  }
  const credentials = adminCredentials();
  const session = request.cookies.get(adminCookie)?.value;
  const ownerToken = request.cookies.get(ownerWorkspaceCookie)?.value;
  const allowedOwner = ownerWorkspacePaths.has(path) && ownerToken;
  const scope = request.nextUrl.searchParams.get("module");
  if ((path === "/workspace.html" && scope && (scope === "staff" || Object.hasOwn(scopedModules, scope)) && await permitsWorkspaceModule(ownerToken, scope))
      || (path === "/api/admin/tour-prices" && await permitsWorkspaceModule(ownerToken, "operations"))
      || (path === "/api/guest-links" && (await permitsWorkspaceModule(ownerToken, "customers")
        || await permitsWorkspaceModule(ownerToken, "customer_service")))) {
    return NextResponse.next({ headers });
  }
  if (!validAdminSession(session, credentials) && !(allowedOwner && await canOpenOwnerWorkspace(ownerToken))) {
    if (path === "/workspace.html" && request.headers.get("sec-fetch-dest") === "iframe") {
      return new NextResponse("Chưa xác thực được phiên quản trị.", { status: 401, headers });
    }
    if (request.method === "GET" && ["/", "/workspace.html", "/admin/accounts"].includes(path)) {
      const host = request.headers.get("host");
      const origin = URL.parse(`${request.nextUrl.protocol}//${host}`);
      const base = origin?.host === host && !origin.username && !origin.password
        ? origin.origin : request.nextUrl.origin;
      return NextResponse.redirect(new URL("/admin", base), { headers });
    }
    return new NextResponse("Authentication required.", { status: credentials ? 401 : 503, headers });
  }

  return NextResponse.next({ headers });
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image).*)"],
};
