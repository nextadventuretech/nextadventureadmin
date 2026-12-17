import trackingFormConfig from "../../public/tracking-form-config";
import { createClient } from "@supabase/supabase-js";
import { isRoutePhoto } from "../route-photos";
import { validTourColor } from "../scoped-workspace";
import TrackingPortal from "./tracking-portal";
import "../../public/legal-documents.css";
import "./tracking.css";

export const metadata = {
  title: "Thông tin chuyến đi | NEXA",
  description: "Tìm chuyến và điền thông tin tham gia cùng NEXA.",
  manifest: "/tracking.webmanifest",
  appleWebApp: { capable: true, title: "Nexa Tracking" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function TrackingPage() {
  const url = process.env.NEXA_SUPABASE_URL;
  const key = process.env.NEXA_SUPABASE_SERVICE_KEY;
  if (!url || !key) return <TrackingPortal routes={[]} catalogFailed />;

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.from("nexa_workspace_state")
    .select("routes:state->routes,schedules:state->routeSchedules,photos:state->routePhotos,tracking:state->routeTracking,points:state->points,colors:state->routeColors").eq("id", 1).maybeSingle();
  const names = [...new Set(Array.isArray(data?.routes) ? data.routes : [])]
    .filter((name) => typeof name === "string" && name.trim());
  const routes = names.map((name) => {
    const entries = data.schedules && Object.hasOwn(data.schedules, name) ? data.schedules[name] : [];
    const dates = Array.isArray(entries)
      ? [...new Set(entries.filter((date) => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort()
      : [];
    const photo = data.photos && Object.hasOwn(data.photos, name) ? data.photos[name] : null;
    const points = Object.hasOwn(data?.points ?? {}, name) ? data.points[name] : {};
    const defaults = trackingFormConfig.optionsForRoute({ [name]: points }, name);
    const trackingOptions = { ...defaults, ...trackingFormConfig.sheetOptions,
      ...trackingFormConfig.optionsForRoute(data.tracking, name) };
    const color = data.colors?.[name];
    return { name, dates, trackingOptions, photo: isRoutePhoto(photo) ? photo : null,
      color: validTourColor(color) ? color : null };
  });
  return <TrackingPortal routes={routes} catalogFailed={Boolean(error)} />;
}
