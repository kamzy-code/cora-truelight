"use client";

import { useState, type FormEvent } from "react";
import { BUTTON, Card, INPUT } from "@/src/components/admin/ui";

export function ChangePasscodeForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== confirm) return setMessage({ text: "The two new passcodes don't match.", ok: false });
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/account/passcode", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current, next }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Couldn't change the passcode.");
      setMessage({ text: "Passcode changed. Use the new one next time you sign in.", ok: true });
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Couldn't change the passcode.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Change my passcode">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Current passcode" autoComplete="current-password" className={INPUT} required />
        <input type="password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="New passcode (12+ characters)" autoComplete="new-password" minLength={12} className={INPUT} required />
        <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="New passcode again" autoComplete="new-password" minLength={12} className={INPUT} required />
        <p className="text-xs text-muted">Use a long passphrase — a few unrelated words is easy to remember and hard to guess.</p>
        <div>
          <button type="submit" disabled={busy || !current || !next || !confirm} className={BUTTON}>
            {busy ? "Saving…" : "Change passcode"}
          </button>
        </div>
        {message && (
          <p role={message.ok ? "status" : "alert"} className="text-sm" style={{ color: message.ok ? "var(--color-muted)" : "var(--color-error)" }}>
            {message.text}
          </p>
        )}
      </form>
    </Card>
  );
}
