import { guestLinks, reply } from "../../guest-links-db";

export const dynamic = "force-dynamic";
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const unavailable = () => reply({ error: "Chưa tải được hồ sơ cũ." }, 503);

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
