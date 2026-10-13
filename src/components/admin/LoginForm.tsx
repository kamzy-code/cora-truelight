"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";

const ERRORS: Record<string, string> = {
  failed: "Sign-in didn't complete. Please try again.",
  not_allowed: "That Google account isn't authorised for CORA.",
};

/** Shows only the sign-in methods this deployment has configured (Google online, passcode for the event laptop). */
export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/admin";
  const [providers, setProviders] = useState<{ google: boolean; passcode: boolean } | null>(null);
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(ERRORS[params.get("error") ?? ""] ?? null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/admin/auth/session")
      .then((res) => res.json())
      .then((body) => {
        if (body.session) router.replace(next);
        else setProviders(body.providers);
      })
      .catch(() => setProviders({ google: false, passcode: false }));
  }, [router, next]);

  async function submitPasscode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/auth/passcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Sign-in failed.");
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
      setBusy(false);
    }
  }

  if (!providers) return <p className="text-center text-sm text-muted">Loading…</p>;

  const none = !providers.google && !providers.passcode;
  return (
    <div className="flex flex-col gap-4">
      {providers.google && (
        <a
          href={`/api/admin/auth/google/start?next=${encodeURIComponent(next)}`}
          className="rounded-full border border-white/10 px-4 py-2.5 text-center text-sm hover:border-primary/60"
        >
          Continue with Google
        </a>
      )}
      {providers.passcode && (
        <form onSubmit={submitPasscode} className="flex flex-col gap-2">
          <input
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Passcode"
            autoComplete="current-password"
            className="rounded-full border border-white/10 bg-white/[0.02] px-4 py-2.5 text-sm placeholder:text-muted focus:border-primary/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !passcode}
            className="rounded-full border border-white/10 px-4 py-2.5 text-sm hover:border-primary/60 disabled:opacity-40"
          >
            {busy ? "Signing in…" : "Sign in with passcode"}
          </button>
        </form>
      )}
      {none && <p className="text-center text-sm text-muted">No sign-in method is configured for this deployment.</p>}
      {error && (
        <p role="alert" className="text-center text-sm" style={{ color: "var(--color-error)" }}>
          {error}
        </p>
      )}
    </div>
  );
}
