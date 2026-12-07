import { randomBytes } from "node:crypto";
import { guestLinks, hashToken, reply } from "../../guest-links-db";

export const dynamic = "force-dynamic";
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const unavailable = () => reply({ error: "Chưa kết nối được kho lưu form Supabase." }, 503);

function sameOrigin(request) {
  const origin = request.headers.get("origin");
  return origin && new URL(request.url).origin === origin;
}

export async function POST(request) {
  if (!sameOrigin(request)) return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  const input = await request.json().catch(() => null);
  const tour = typeof input?.tour === "string" ? input.tour.trim() : "";
  if (!tour || tour.length > 120 || !/^\d{4}-\d{2}-\d{2}$/.test(input?.date))
    return reply({ error: "Thông tin chuyến không hợp lệ." }, 400);
  try {
    const token = randomBytes(32).toString("base64url");
    const [row] = await guestLinks(
      { select: "id,expires_at" },
      { method: "POST", body: JSON.stringify({
        token_hash: hashToken(token), tour, departure_date: input.date,
      }) },
    );
    return reply({ id: row.id, expiresAt: row.expires_at, token }, 201);
  } catch {
    return unavailable();
  }
}

export async function GET(request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !idPattern.test(id)) return reply({ error: "Mã form không hợp lệ." }, 400);
  try {
    const [row] = await guestLinks({ id: "eq." + id, select: "profile,submitted_at,revoked_at" });
    return row ? reply(row) : reply({ error: "Không tìm thấy form." }, 404);
  } catch {
    return unavailable();
  }
}

export async function PATCH(request) {
  if (!sameOrigin(request)) return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  const id = new URL(request.url).searchParams.get("id");
  const input = await request.json().catch(() => null);
  if (!id || !idPattern.test(id) || typeof input?.token !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(input.token)) {
    return reply({ error: "Mã form không hợp lệ." }, 400);
  }
  try {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const [row] = await guestLinks(
      { id: "eq." + id, token_hash: "eq." + hashToken(input.token),
        revoked_at: "is.null", select: "id,expires_at" },
      { method: "PATCH", body: JSON.stringify({
        token_hash: hashToken(token), expires_at: expiresAt, submitted_at: null,
      }) },
    );
    if (!row) return reply({ error: "Link đã đổi hoặc đã thu hồi." }, 409);
    return reply({ id: row.id, token, expiresAt: row.expires_at });
  } catch {
    return unavailable();
  }
}

export async function DELETE(request) {
  if (!sameOrigin(request)) return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !idPattern.test(id)) return reply({ error: "Mã form không hợp lệ." }, 400);
  try {
    await guestLinks(
      { id: "eq." + id, revoked_at: "is.null", select: "id" },
      { method: "PATCH", body: JSON.stringify({ revoked_at: new Date().toISOString() }) },
    );
    return reply({ revoked: true });
  } catch {
    return unavailable();
  }
}
