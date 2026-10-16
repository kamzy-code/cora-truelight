"use client";

import { useState, type FormEvent } from "react";
import { Badge, BUTTON, Card, formatWhen, INPUT } from "@/src/components/admin/ui";
import type { TeamMemberView } from "@/src/team/types";

type Role = "admin" | "editor";
interface Secret {
  who: string;
  passcode: string;
}

const ROLE_HELP: Record<Role, string> = {
  admin: "Everything, including Team, Settings and the event tools.",
  editor: "Knowledge, announcements and reports only.",
};

export function TeamManager({ initial, currentUid }: { initial: TeamMemberView[] | null; currentUid: string | null }) {
  const [members, setMembers] = useState<TeamMemberView[]>(initial ?? []);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("editor");
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState<Secret | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(initial === null ? "The database is unavailable right now." : null);

  async function call(url: string, method: string, payload?: unknown) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: payload ? JSON.stringify(payload) : undefined });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  function upsert(m: TeamMemberView) {
    setMembers((list) => (list.some((x) => x.id === m.id) ? list.map((x) => (x.id === m.id ? m : x)) : [...list, m]));
  }

  function reveal(who: string, passcode: string) {
    setSecret({ who, passcode });
    setCopied(false);
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const data = await call("/api/admin/team", "POST", { name, username: username || undefined, email: email || undefined, role });
    if (!data) return;
    upsert(data.member);
    if (data.passcode) reveal(data.member.name, data.passcode);
    else setSecret(null);
    setName("");
    setUsername("");
    setEmail("");
  }

  async function patch(m: TeamMemberView, change: object) {
    const data = await call(`/api/admin/team/${m.id}`, "PATCH", change);
    if (data) upsert(data.member);
  }

  async function resetPasscode(m: TeamMemberView) {
    if (!window.confirm(`Reset ${m.name}'s passcode? Their current passcode stops working immediately.`)) return;
    const data = await call(`/api/admin/team/${m.id}/reset-passcode`, "POST");
    if (data) {
      upsert(data.member);
      reveal(m.name, data.passcode);
    }
  }

  async function copy() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret.passcode);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {secret && (
        <section className="rounded-2xl border p-5" style={{ borderColor: "var(--color-primary)", background: "rgba(var(--color-primary-rgb),0.08)" }} role="status">
          <h2 className="font-medium">Passcode for {secret.who}</h2>
          <p className="mt-1 text-sm text-muted">
            Copy it now and send it to them privately — <strong>it will never be shown again</strong>. They can change it under their account after signing in.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-sm tracking-wide">{secret.passcode}</code>
            <button type="button" onClick={copy} className={BUTTON}>{copied ? "Copied" : "Copy"}</button>
            <button type="button" onClick={() => setSecret(null)} className={BUTTON}>I&apos;ve saved it</button>
          </div>
        </section>
      )}

      <Card title="Add a team member">
        <form onSubmit={add} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Full name" className={INPUT} required />
            <select value={role} onChange={(e) => setRole(e.target.value as Role)} className={INPUT} aria-label="Role">
              <option value="editor">Editor</option>
              <option value="admin">Admin</option>
            </select>
            <input value={username} onChange={(e) => setUsername(e.target.value)} maxLength={40} placeholder="Username (for passcode sign-in)" autoCapitalize="none" className={INPUT} />
            <input value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} type="email" placeholder="Google email (optional)" className={INPUT} />
          </div>
          <p className="text-xs text-muted">
            {ROLE_HELP[role]} Give a <strong>username</strong> and a passcode is generated for them; give a <strong>Google email</strong> and they can sign in with
            Google (once Google sign-in is set up). Either, or both.
          </p>
          <div>
            <button type="submit" disabled={busy || !name.trim() || (!username.trim() && !email.trim())} className={BUTTON}>
              Add member
            </button>
          </div>
        </form>
        {error && <p role="alert" className="mt-3 text-sm" style={{ color: "var(--color-error)" }}>{error}</p>}
      </Card>

      <div className="flex flex-col gap-3">
        {members.length === 0 && !error && <p className="text-sm text-muted">No team members yet — you&apos;re signed in with the shared passcode or an environment allowlist.</p>}
        {members.map((m) => {
          const isMe = m.id === currentUid;
          return (
            <Card key={m.id}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-medium">{m.name}</h3>
                {isMe && <Badge>you</Badge>}
                <Badge tone={m.active ? "good" : "bad"}>{m.active ? "active" : "deactivated"}</Badge>
                <Badge tone={m.role === "admin" ? "warn" : "neutral"}>{m.role}</Badge>
              </div>
              <p className="mt-2 text-sm text-muted">
                {m.username ? `Username: ${m.username}` : "No username (Google only)"}
                {m.email ? ` · ${m.email}` : ""}
                {" · "}
                {m.hasPasscode ? "has a passcode" : "no passcode"}
              </p>
              <p className="mt-1 text-xs text-muted">
                Last signed in {formatWhen(m.lastLoginAt)} · added by {m.createdBy}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  value={m.role}
                  disabled={busy || isMe}
                  onChange={(e) => patch(m, { role: e.target.value })}
                  title={isMe ? "You can't change your own role" : undefined}
                  className={`${INPUT} max-w-[9rem]`}
                  aria-label={`Role for ${m.name}`}
                >
                  <option value="editor">Editor</option>
                  <option value="admin">Admin</option>
                </select>
                {m.username && (
                  <button type="button" disabled={busy || !m.active} onClick={() => resetPasscode(m)} className={BUTTON}>
                    Reset passcode
                  </button>
                )}
                {!isMe && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (m.active && !window.confirm(`Deactivate ${m.name}? They are signed out and blocked immediately.`)) return;
                      void patch(m, { active: !m.active });
                    }}
                    className={BUTTON}
                  >
                    {m.active ? "Deactivate" : "Reactivate"}
                  </button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
