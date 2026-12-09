export const ownerWorkspaceCookie = "nexa_owner_workspace";
export const workspaceModeCookie = "nexa_workspace_mode";

function supabaseHeaders(token) {
  const base = URL.parse(process.env.NEXA_SUPABASE_URL ?? "");
  const key = process.env.NEXA_SUPABASE_PUBLISHABLE_KEY;
  const local = process.env.NODE_ENV === "development"
    && base?.protocol === "http:" && base.hostname === "127.0.0.1";
  if ((base?.protocol !== "https:" && !local) || !key?.startsWith("sb_publishable_")
      || !token || token.length > 3500) return null;
  return { base, headers: { apikey: key, Authorization: `Bearer ${token}` } };
}

export async function canOpenOwnerWorkspace(token) {
  return (await workspaceMembership(token))?.role === "owner";
}

export async function workspaceMembership(token) {
  const config = supabaseHeaders(token);
  if (!config) return null;
  const url = new URL("/rest/v1/nexa_staff?select=role,modules&active=is.true&limit=1", config.base);
  try {
    // RLS permits a staff member to read only their own active membership.
    const response = await fetch(url, {
      headers: config.headers, cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    return response.ok ? (await response.json())[0] ?? null : null;
  } catch {
    return null;
  }
}
