import { workspaceMembership } from "./owner-workspace";
import { accountModules, workspaceModules } from "./staff/roles";
import travelDocuments from "../public/travel-documents";

export const validRouteContracts = travelDocuments.validRouteContracts;
export const validRouteScheduleEnds = travelDocuments.validRouteScheduleEnds;
export const validWaiverTemplate = travelDocuments.validWaiverTemplate;

// Write scopes deliberately cover data owned by each page, not dependency data.
export const scopedModules = {
  customer_service: {
    pages: workspaceModules.orders,
    read: ["seq", "prices", "routes", "routeSchedules", "routeTracking", "routeColors", "points", "routeServices", "routeServiceLabels", "retiredRouteServices", "credits", "payments", "sources", "fields", "bookingForms", "documents"],
    write: [],
  },
  customers: {
    pages: workspaceModules.customers,
    read: ["routeTracking", "points", "customerProfiles", "bookingForms", "credits", "fields", "sources", "refunds", "seq"],
    write: ["customerProfiles", "bookingForms", "credits", "refunds", "seq"],
  },
  operations: {
    pages: workspaceModules.tours,
    read: ["prices", "routes", "routeSchedules", "routeScheduleEnds", "routePhotos", "routeTracking", "routeContracts", "routeColors", "routeServices", "routeServiceLabels", "retiredRouteServices", "assignments", "guideAssignments", "points", "fields", "operationRoles", "operationRoleCatalog"],
    write: ["prices", "routes", "routeSchedules", "routeScheduleEnds", "routePhotos", "routeTracking", "routeContracts", "routeColors", "routeServices", "routeServiceLabels", "retiredRouteServices", "assignments", "guideAssignments"],
  },
  accounting: {
    pages: workspaceModules.finance,
    read: ["routes", "prices", "routeScheduleEnds", "routeContracts", "payments", "refunds", "expenses", "vatRate", "credits", "sources", "documents", "templates", "bookingForms", "seq"],
    write: ["refunds", "expenses", "vatRate", "credits", "documents", "seq"],
  },
  settings: {
    pages: workspaceModules.settings,
    read: ["sources", "fields", "points", "templates", "routes", "routeTracking", "operationRoles", "operationRoleCatalog"],
    write: ["sources", "fields", "points", "templates", "routeTracking", "operationRoles", "operationRoleCatalog"],
  },
};

export async function permitsWorkspaceModule(token, scope) {
  return Boolean(await workspaceAccess(token, scope));
}

export const validTourColor = (color) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);

export function validRouteColors(colors) {
  return colors && typeof colors === "object" && !Array.isArray(colors)
    && Object.entries(colors).every(([tour, color]) => tour.trim() && tour.length <= 120 && validTourColor(color));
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

export function validOperationRoles(roles) {
  if (!Array.isArray(roles) || roles.length > 83) return false;
  const seen = new Set();
  return roles.every((role) => {
    if (typeof role !== "string" || !role.trim() || role.length > 80) return false;
    const key = role.trim().normalize("NFC").toLocaleLowerCase("vi");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function validOperationsPeople(assignments) {
  if (!assignments || typeof assignments !== "object" || Array.isArray(assignments)) return false;
  return Object.values(assignments).every((assignment) => {
    if (!assignment || typeof assignment !== "object" || !Object.hasOwn(assignment, "people")) return true;
    const { people } = assignment;
    return Array.isArray(people) && people.length <= 100 && people.every((person) =>
      typeof person?.name === "string" && person.name.length <= 120 &&
      typeof person.phone === "string" && person.phone.length <= 30 &&
      Boolean(person.name.trim() || person.phone.trim()) &&
      typeof person.role === "string" && person.role.length <= 80);
  });
}
