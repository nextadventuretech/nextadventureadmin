import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const adminCookie = "nexa_admin_session";
export const sessionLifetime = 8 * 60 * 60;

export function adminCredentials() {
  const username = process.env.NEXA_ADMIN_USER;
  const password = process.env.NEXA_ADMIN_PASSWORD;
  return username && password?.length >= 20 ? { username, password } : null;
}

export function matchesAdminCredentials(input, credentials) {
  const hash = (value) => createHash("sha256").update(value).digest();
  const usernameMatches = timingSafeEqual(hash(input.username), hash(credentials.username));
  const passwordMatches = timingSafeEqual(hash(input.password), hash(credentials.password));
  return usernameMatches && passwordMatches;
}

function sign(value, credentials) {
  return createHmac("sha256", credentials.password)
    .update(JSON.stringify(["nexa-admin-session", credentials.username, value]))
    .digest();
}

export function createAdminSession(credentials) {
  const expires = Math.floor(Date.now() / 1000) + sessionLifetime;
  const value = `${expires}.${randomBytes(16).toString("hex")}`;
  return `${value}.${sign(value, credentials).toString("hex")}`;
}

export function validAdminSession(session, credentials) {
  const match = /^(\d{10,12})\.([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(session ?? "");
  if (!credentials || !match || Number(match[1]) <= Date.now() / 1000) return false;
  return timingSafeEqual(sign(`${match[1]}.${match[2]}`, credentials), Buffer.from(match[3], "hex"));
}
