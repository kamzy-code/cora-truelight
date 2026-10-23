import { redirect, unstable_rethrow } from "next/navigation";
import { getSession } from "@/src/server/auth/authorize";
import { can, type Permission } from "@/src/server/auth/permissions";
import type { Session } from "@/src/server/auth/session";

/** For server-rendered admin pages: sign-in required, then the specific permission; otherwise bounce to a page they can use. */
export async function requirePagePermission(permission: Permission): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/admin/login");
  if (!can(session.role, permission)) redirect("/admin");
  return session;
}

/** Runs a loader and returns a fallback on failure — one broken data source must not blank a whole admin page. */
export async function safely<T>(load: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await load();
  } catch (error) {
    unstable_rethrow(error); // Next's own control-flow signals (redirect, not-found, "this page is dynamic") must never be swallowed as a data error
    console.error("admin page data unavailable:", error instanceof Error ? error.message : error);
    return fallback;
  }
}
