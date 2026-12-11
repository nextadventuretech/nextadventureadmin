import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import StaffWorkspace from "./staff/staff-workspace";
import { ownerWorkspaceCookie, workspaceModeCookie } from "./owner-workspace";
import routes from "../public/manage-routes";
import "./staff/staff.css";

export default async function ManageEntry({ searchParams, workspace = false, path = "/" }) {
  const url = process.env.NEXA_SUPABASE_URL;
  const key = process.env.NEXA_SUPABASE_PUBLISHABLE_KEY;
  let configured = false;
  let demo = false;
  try {
    const endpoint = new URL(url);
    const localDevelopment = process.env.NODE_ENV === "development"
      && endpoint.protocol === "http:" && endpoint.hostname === "127.0.0.1";
    configured = (endpoint.protocol === "https:" || localDevelopment)
      && key?.startsWith("sb_publishable_");
    demo = configured && localDevelopment;
  } catch {
    // Keep the sign-in page available before Supabase is configured.
  }
  const [jar, query] = await Promise.all([cookies(), searchParams]);
  const mode = jar.get(workspaceModeCookie)?.value;
  const token = jar.get(ownerWorkspaceCookie)?.value;
  // This only starts the iframe earlier. Its middleware and API still authorize the session.
  const initialWorkspace = configured && query?.signedOut === undefined && token && token.length <= 3500
    && (mode === "staff" || mode === "owner") ? mode : null;
  if (workspace && !initialWorkspace) {
    const queryString = new URLSearchParams();
    if (typeof query?.order_id === "string") queryString.set("order_id", query.order_id);
    if (typeof query?.contract_id === "string") queryString.set("contract_id", query.contract_id);
    const next = routes.destination(path + (queryString.size ? "?" + queryString : ""));
    redirect(path === "/" ? "/login" : "/login?" + new URLSearchParams({ next }));
  }
  return <StaffWorkspace url={configured ? url : null} publishableKey={configured ? key : null}
    demo={demo} initialWorkspace={initialWorkspace}
    initialSessionDigest={initialWorkspace ? createHash("sha256").update(token).digest("hex") : null} />;
}
