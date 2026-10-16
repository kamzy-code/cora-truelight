import { redirect } from "next/navigation";
import { AdminNav } from "@/src/components/admin/AdminNav";
import { getSession } from "@/src/server/auth/authorize";
import { can } from "@/src/server/auth/permissions";

/** Defence in depth: the proxy already redirects, but the shell re-checks the session itself before rendering anything. */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/admin/login");

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-6 px-4 py-6">
      <AdminNav
        email={session.email}
        role={session.role}
        showEventTools={can(session.role, "operator")}
        showSettings={can(session.role, "settings")}
        showTeam={can(session.role, "team")}
        hasAccount={Boolean(session.uid)}
      />
      <div className="flex-1">{children}</div>
    </div>
  );
}
