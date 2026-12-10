import { workspaceMembership } from "./owner-workspace";
import { accountModules, workspaceModules } from "./staff/roles";

// Write scopes deliberately cover data owned by each page, not dependency data.
export const scopedModules = {
  customer_service: {
    pages: workspaceModules.orders,
    read: ["seq", "prices", "routes", "routeSchedules", "routeServices", "routeServiceLabels", "retiredRouteServices", "credits", "payments", "sources", "fields", "bookingForms", "documents"],
    write: [],
  },
  customers: {
    pages: workspaceModules.customers,
    read: ["customerProfiles", "bookingForms", "credits", "fields", "sources", "refunds", "seq"],
    write: ["customerProfiles", "bookingForms", "credits", "refunds", "seq"],
  },
  operations: {
    pages: workspaceModules.tours,
    read: ["prices", "routes", "routeSchedules", "routePhotos", "routeServices", "routeServiceLabels", "retiredRouteServices", "assignments", "guideAssignments", "fields"],
    write: ["prices", "routes", "routeSchedules", "routePhotos", "routeServices", "routeServiceLabels", "retiredRouteServices", "assignments", "guideAssignments"],
  },
  accounting: {
    pages: workspaceModules.finance,
    read: ["payments", "refunds", "expenses", "vatRate", "credits", "sources", "documents", "templates", "bookingForms", "seq"],
    write: ["refunds", "expenses", "vatRate", "credits", "documents", "seq"],
  },
  settings: {
    pages: workspaceModules.settings,
    read: ["sources", "fields", "points", "templates", "routes"],
    write: ["sources", "fields", "points", "templates"],
  },
};

export async function permitsWorkspaceModule(token, scope) {
  return Boolean(await workspaceAccess(token, scope));
}

export async function workspaceAccess(token, scope) {
  if (scope !== "staff" && !Object.hasOwn(scopedModules, scope)) return null;
  const membership = await workspaceMembership(token);
  if (!membership) return null;
  const granted = accountModules(membership);
  const scopes = scope === "staff" ? granted.filter((id) => Object.hasOwn(scopedModules, id)) : granted.includes(scope) ? [scope] : [];
  if (!scopes.length) return null;
  return { scopes, policy: Object.fromEntries(["pages", "read", "write"].map((key) =>
    [key, [...new Set(scopes.flatMap((id) => scopedModules[id][key]))]])) };
}

export function validRouteSchedules(schedules) {
  return schedules && typeof schedules === "object" && !Array.isArray(schedules)
    && Object.entries(schedules).every(([route, dates]) => route.trim() && route.length <= 120
      && Array.isArray(dates) && new Set(dates).size === dates.length
      && dates.every((date) => {
        if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
        const parsed = new Date(date);
        return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
      }));
}
