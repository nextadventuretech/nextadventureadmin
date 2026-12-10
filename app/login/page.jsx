import ManageEntry from "../manage-entry";

export const dynamic = "force-dynamic";
export const metadata = { title: "Đăng nhập | NEXA" };

export default function LoginPage({ searchParams }) {
  return <ManageEntry searchParams={searchParams} />;
}
