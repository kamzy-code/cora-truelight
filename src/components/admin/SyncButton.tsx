"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BUTTON } from "@/src/components/admin/ui";

export function SyncButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  async function sync() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/knowledge/sync", { method: "POST" });
      const body = await res.json().catch(() => ({}));
      setMessage({ text: body.message ?? body.error ?? "Couldn't start the sync.", ok: res.ok });
      if (res.ok) setTimeout(() => router.refresh(), 5000);
    } catch {
      setMessage({ text: "Couldn't reach the server.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" onClick={sync} disabled={busy} className={BUTTON}>
        {busy ? "Starting…" : "Sync now"}
      </button>
      {message && (
        <p role="status" className="text-sm" style={{ color: message.ok ? "var(--color-muted)" : "var(--color-error)" }}>
          {message.text}
        </p>
      )}
    </div>
  );
}
