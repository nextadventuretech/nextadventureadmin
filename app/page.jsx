import ManageEntry from "./manage-entry";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quản lý | NEXA" };

export default function Page({ searchParams }) {
  return <ManageEntry searchParams={searchParams} workspace />;
}
