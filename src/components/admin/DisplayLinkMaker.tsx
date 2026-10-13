"use client";

import { useState } from "react";

/** Generates a view-only link for a projector/OBS browser source that can't sign in. Treat it like a password. */
export function DisplayLinkMaker() {
  const [link, setLink] = useState<{ url: string; days: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setError(null);
    try {
      const res = await fetch("/api/admin/display-link", { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Couldn't create the link.");
      setLink({ url: body.url, days: body.expiresInDays });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the link.");
    }
  }

  return (
    <section>
      <h2 className="font-medium">Display link</h2>
      <p className="mt-1 text-sm text-muted">
        A view-only link for the venue screen or OBS. It can show the stage display and nothing else, and expires after 30
        days. Anyone with the link can open the display, so don&apos;t share it publicly.
      </p>
      <button
        type="button"
        onClick={generate}
        className="mt-3 rounded-full border border-white/10 px-4 py-2 text-sm hover:border-primary/60"
      >
        Generate display link
      </button>
      {link && (
        <div className="mt-3 flex flex-col gap-1">
          <input
            readOnly
            value={link.url}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded border border-white/10 bg-white/[0.02] p-2 font-mono text-xs"
          />
          <span className="text-xs text-muted">Valid for {link.days} days.</span>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm" style={{ color: "var(--color-error)" }}>
          {error}
        </p>
      )}
    </section>
  );
}
