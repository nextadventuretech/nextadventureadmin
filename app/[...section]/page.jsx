import { notFound } from "next/navigation";
import ManageEntry from "../manage-entry";
import routes from "../../public/manage-routes";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quản lý | NEXA" };

export default async function Page({ params, searchParams }) {
  const { section } = await params;
  const path = "/" + section.join("/");
  if (!routes.parse(path)) notFound();
  return <ManageEntry searchParams={searchParams} workspace path={path} />;
}
