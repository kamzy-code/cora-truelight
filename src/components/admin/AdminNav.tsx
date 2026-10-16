"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Overview", exact: true },
  { href: "/admin/knowledge", label: "Knowledge" },
  { href: "/admin/announcements", label: "Announcements" },
  { href: "/admin/reports", label: "Reports" },
];

export function AdminNav({
  email,
  role,
  showEventTools,
  showSettings,
  showTeam,
  hasAccount,
}: {
  email: string;
  role: string;
  showEventTools: boolean;
  showSettings: boolean;
  showTeam: boolean;
  hasAccount: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }

  const links = [
    ...LINKS,
    ...(showTeam ? [{ href: "/admin/team", label: "Team" }] : []),
    ...(showSettings ? [{ href: "/admin/settings", label: "Settings" }] : []),
    ...(showEventTools ? [{ href: "/admin/events", label: "Event tools" }] : []),
  ];
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
      <div className="flex items-center gap-6">
        <span className="font-semibold tracking-tight">CORA admin</span>
        <nav className="flex flex-wrap gap-4 text-sm">
          {links.map((link) => {
            const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={active ? "text-primary" : "text-muted hover:text-text"}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="flex items-center gap-3 text-xs text-muted">
        <span>
          {hasAccount ? (
            <Link href="/admin/account" className="hover:text-text">
              {email}
            </Link>
          ) : (
            email
          )}{" "}
          · {role}
        </span>
        <button type="button" onClick={signOut} className="hover:text-text">
          Sign out
        </button>
      </div>
    </header>
  );
}
