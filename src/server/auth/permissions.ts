export type Role = "admin" | "editor";

/**
 * What a signed-in person may do. Endpoints check a permission, never a role
 * name, so adding a role later (e.g. a reviewer) is a change to this table
 * alone — not a hunt through every route.
 */
export type Permission =
  | "operator" // prerecorded library, live-AI operator console, stage controls
  | "display" // read-only stage display (also grantable through a display link)
  | "knowledge" // knowledge sources & sync
  | "announcements"
  | "feedback"
  | "users" // sessions/devices: display links
  | "settings" // live service switches and spend caps
  | "team"; // managing who can sign in

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: ["operator", "display", "knowledge", "announcements", "feedback", "users", "settings", "team"],
  editor: ["knowledge", "announcements", "feedback"],
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function isRole(value: unknown): value is Role {
  return value === "admin" || value === "editor";
}
