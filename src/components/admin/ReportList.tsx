"use client";

import { useState } from "react";
import type { FeedbackEntry } from "@/src/server/feedback/FeedbackStore";
import { Badge, BUTTON, Card, formatWhen } from "@/src/components/admin/ui";

export function ReportList({ initial }: { initial: FeedbackEntry[] | null }) {
  const [reports, setReports] = useState(initial ?? []);
  const [error, setError] = useState<string | null>(initial === null ? "The database is unavailable right now." : null);

  async function toggle(r: FeedbackEntry) {
    const status = r.status === "new" ? "reviewed" : "new";
    setError(null);
    try {
      const res = await fetch(`/api/admin/reports/${r.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn't update the report.");
      setReports((list) => list.map((x) => (x.id === r.id ? { ...x, status } : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update the report.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <p role="alert" className="text-sm" style={{ color: "var(--color-error)" }}>{error}</p>}
      {reports.length === 0 && !error && <p className="text-sm text-muted">No reports. 🎉</p>}
      {reports.map((r) => (
        <Card key={r.id}>
          <div className="flex items-center justify-between gap-2">
            <Badge tone={r.status === "new" ? "warn" : "good"}>{r.status}</Badge>
            <span className="font-mono text-xs text-muted">{formatWhen(r.createdAt)}</span>
          </div>
          {r.question && <p className="mt-3 text-sm"><span className="text-muted">Asked: </span>{r.question}</p>}
          <p className="mt-2 whitespace-pre-wrap text-sm"><span className="text-muted">CORA said: </span>{r.answer}</p>
          {r.note && <p className="mt-2 text-sm"><span className="text-muted">Note: </span>{r.note}</p>}
          <button type="button" onClick={() => toggle(r)} className={`${BUTTON} mt-3`}>
            {r.status === "new" ? "Mark reviewed" : "Reopen"}
          </button>
        </Card>
      ))}
    </div>
  );
}
