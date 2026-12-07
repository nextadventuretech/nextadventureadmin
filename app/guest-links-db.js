import { createHash } from "node:crypto";

export function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function reply(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export async function guestLinks(query = {}, options = {}) {
  const origin = process.env.NEXA_SUPABASE_URL;
  const key = process.env.NEXA_SUPABASE_SERVICE_KEY;
  if (!origin || !key) throw new Error("Guest links are not configured");
  const url = new URL("/rest/v1/nexa_guest_links", origin);
  if (url.protocol !== "https:") throw new Error("Invalid Supabase URL");
  url.search = new URLSearchParams(query).toString();
  const headers = {
    apikey: key,
    "Content-Type": "application/json",
    Prefer: "return=representation",
    ...(key.startsWith("eyJ") ? { Authorization: "Bearer " + key } : {}),
  };
  const response = await fetch(url, { ...options, headers, cache: "no-store" });
  if (!response.ok) throw new Error("Guest link storage unavailable");
  return response.json();
}
