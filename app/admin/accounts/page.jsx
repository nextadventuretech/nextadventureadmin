import AccountManager from "./account-manager";
import "../../staff/staff.css";

export const metadata = { title: "Quản lý tài khoản | NEXA" };

export default async function AccountsPage({ searchParams }) {
  const { embedded } = await searchParams;
  return <AccountManager embedded={embedded === "1"} />;
}
