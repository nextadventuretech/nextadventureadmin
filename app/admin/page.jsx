import StaffWorkspace from "../staff/staff-workspace";
import "../staff/staff.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Đăng nhập | NEXA" };

export default function AdminPage() {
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
  return <StaffWorkspace url={configured ? url : null} publishableKey={configured ? key : null} demo={demo} />;
}
