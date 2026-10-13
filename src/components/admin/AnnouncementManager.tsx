"use client";

import { useState, type FormEvent } from "react";
import type { Announcement } from "@/src/announcements/types";
import { Badge, BUTTON, Card, formatWhen, INPUT } from "@/src/components/admin/ui";

const TONE = { published: "good", draft: "neutral", archived: "warn" } as const;

/** <input type="datetime-local"> works in local time without a zone; convert both ways. */
const toLocalInput = (iso: string | null) => (iso ? new Date(Date.parse(iso) - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "");
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

export function AnnouncementManager({ initial }: { initial: Announcement[] | null }) {
  const [items, setItems] = useState<Announcement[]>(initial ?? []);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [expires, setExpires] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initial === null ? "The database is unavailable right now." : null);

  function reset() {
    setEditingId(null);
    setTitle("");
    setBody("");
    setExpires("");
  }

  function upsert(a: Announcement) {
    setItems((list) => [a, ...list.filter((x) => x.id !== a.id)]);
  }

  async function call(url: string, method: string, payload: unknown): Promise<Announcement | null> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      return data.announcement as Announcement;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent, publish: boolean) {
    e.preventDefault();
    const content = { title, body, expiresAt: fromLocalInput(expires) };
    const saved = editingId
      ? await call(`/api/admin/announcements/${editingId}`, "PATCH", content)
      : await call("/api/admin/announcements", "POST", { ...content, publish });
    if (!saved) return;
    // Editing then pressing Publish: the content is saved first, then the status flips.
    const final = editingId && publish && saved.status !== "published"
      ? await call(`/api/admin/announcements/${saved.id}`, "PATCH", { status: "published" })
      : saved;
    if (final) {
      upsert(final);
      reset();
    }
  }

  async function setStatus(a: Announcement, status: "published" | "archived") {
    const updated = await call(`/api/admin/announcements/${a.id}`, "PATCH", { status });
    if (updated) upsert(updated);
  }

  function edit(a: Announcement) {
    setEditingId(a.id);
    setTitle(a.title);
    setBody(a.body);
    setExpires(toLocalInput(a.expiresAt));
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title={editingId ? "Edit announcement" : "New announcement"}>
        <form onSubmit={(e) => submit(e, false)} className="flex flex-col gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Title — e.g. Evening session moved" className={INPUT} required />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} rows={3} placeholder="What visitors need to know — e.g. Tonight's session now starts at 6:00 PM." className={INPUT} required />
          <label className="flex flex-col gap-1 text-xs text-muted">
            Stops being shown at (optional)
            <input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} className={`${INPUT} max-w-xs`} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !title.trim() || !body.trim()} className={BUTTON}>
              {editingId ? "Save changes" : "Save as draft"}
            </button>
            <button
              type="button"
              disabled={busy || !title.trim() || !body.trim()}
              onClick={(e) => submit(e as unknown as FormEvent, true)}
              className={`${BUTTON} border-primary/50 text-primary`}
            >
              Publish now
            </button>
            {editingId && (
              <button type="button" onClick={reset} className={BUTTON}>
                Cancel
              </button>
            )}
          </div>
        </form>
        {error && (
          <p role="alert" className="mt-3 text-sm" style={{ color: "var(--color-error)" }}>
            {error}
          </p>
        )}
      </Card>

      <div className="flex flex-col gap-3">
        {items.length === 0 && <p className="text-sm text-muted">No announcements yet.</p>}
        {items.map((a) => (
          <Card key={a.id}>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={TONE[a.status]}>{a.status}</Badge>
              <h3 className="font-medium">{a.title}</h3>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{a.body}</p>
            <p className="mt-2 text-xs text-muted">
              {a.publishedAt ? `Published ${formatWhen(a.publishedAt)}` : "Not published"} · expires {a.expiresAt ? formatWhen(a.expiresAt) : "when archived"} · last edited by {a.updatedBy}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => edit(a)} className={BUTTON}>Edit</button>
              {a.status !== "published" && (
                <button type="button" disabled={busy} onClick={() => setStatus(a, "published")} className={BUTTON}>
                  {a.status === "archived" ? "Re-publish" : "Publish"}
                </button>
              )}
              {a.status === "published" && (
                <button type="button" disabled={busy} onClick={() => setStatus(a, "archived")} className={BUTTON}>Archive</button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
