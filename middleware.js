import { NextResponse } from "next/server";
import { adminCookie, adminCredentials, validAdminSession } from "./app/admin-session";
import { canOpenOwnerWorkspace, ownerWorkspaceCookie } from "./app/owner-workspace";
import { permitsWorkspaceModule, scopedModules } from "./app/scoped-workspace";
import routes from "./public/manage-routes";

const ownerWorkspacePaths = new Set([
  "/workspace.html", "/accounts", "/api/guest-links", "/api/admin/tour-prices",
]);
const workspaceAssets = new Set(["/workspace.css", "/legal-documents.css", "/mobile-form.css", "/workspace.js", "/workspace-xlsx.js", "/travel-documents.js", "/manage-routes.js", "/tracking-form-config.js", "/nexa-brand.png", "/nexa-mountain.png"]);
const appIcons = new Set(["/nexa-app-180.png", "/nexa-app-192.png", "/nexa-app-512.png"]);
const trackingHostname = "tracking.nextadventure.vn";

export async function middleware(request) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
  };
  const path = request.nextUrl.pathname;
  const publicHeaders = { ...headers, "Referrer-Policy": "no-referrer" };
  const hostname = request.headers.get("host")?.split(":")[0].toLowerCase();
  if (appIcons.has(path) || path === "/tracking.webmanifest" || path === "/manage.webmanifest") {
    return NextResponse.next({ headers: { "X-Robots-Tag": "noindex" } });
  }
  if (hostname === "manage.nextadventure.vn" && path === "/tracking") {
    const portal = new URL(`https://${trackingHostname}/`);
    portal.search = request.nextUrl.search;
    return NextResponse.redirect(portal, { status: 307, headers: publicHeaders });
  }
  if (hostname === trackingHostname) {
    if (path === "/") {
      const portal = request.nextUrl.clone();
      portal.pathname = "/tracking";
      return NextResponse.rewrite(portal, { headers: publicHeaders });
    }
    if (!["/tracking", "/api/tracking", "/favicon.ico", "/nexa-mountain.png"].includes(path)) {
      return new NextResponse(null, { status: 404, headers: publicHeaders });
    }
  }
  if (["/booking", "/api/booking", "/tracking", "/api/tracking"].includes(path)) {
    return NextResponse.next({ headers: publicHeaders });
  }
  // These static files contain only the interface. The workspace and its data remain protected.
  if (workspaceAssets.has(path)) return NextResponse.next({ headers: { "X-Robots-Tag": "noindex" } });
  if (routes.parse(path) || ["/login", "/api/admin/session", "/api/admin/accounts", "/api/admin/workspace",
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
      return new NextResponse("<!doctype html><html lang=\"vi\"><title>Nexa</title></html>", {
        status: 401, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
      });
    }
    if (request.method === "GET" && ["/workspace.html", "/accounts"].includes(path)) {
      return new NextResponse(null, { status: 307, headers: { ...headers, Location: "/login" } });
    }
    return new NextResponse("Authentication required.", { status: credentials ? 401 : 503, headers });
  }

  return NextResponse.next({ headers });
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image).*)"],
};
