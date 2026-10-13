import { isRole, type Role } from "@/src/server/auth/permissions";

/**
 * Parses ADMIN_ALLOWLIST: comma-separated `email:role` pairs, e.g.
 * `pastor@example.org:admin,media@example.org:editor`. A bare email defaults to
 * `editor` (least privilege). Malformed entries are skipped, never widened.
 */
export function parseAllowlist(raw: string | undefined): Map<string, Role> {
  const allowlist = new Map<string, Role>();
  for (const entry of (raw ?? "").split(",")) {
    const [emailRaw, roleRaw] = entry.trim().split(":");
    const email = emailRaw?.trim().toLowerCase();
    if (!email || !email.includes("@")) continue;
    const role = roleRaw?.trim().toLowerCase();
    if (role === undefined || role === "") allowlist.set(email, "editor");
    else if (isRole(role)) allowlist.set(email, role);
  }
  return allowlist;
}

export function roleForEmail(raw: string | undefined, email: string): Role | null {
  return parseAllowlist(raw).get(email.trim().toLowerCase()) ?? null;
}
