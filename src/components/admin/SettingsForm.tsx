"use client";

import { useState } from "react";
import { Badge, BUTTON, Card, formatWhen, INPUT } from "@/src/components/admin/ui";
import type { SettingsView } from "@/src/settings/view";

type Toggle = "voiceEnabled" | "maintenance" | "humanCheckEnabled";

const TIER = { full: ["good", "Full — text and voice"], text_only: ["warn", "Text only"], offline: ["bad", "Offline — fallback page"] } as const;

function Switch({ on, disabled, onClick, label }: { on: boolean; disabled?: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="relative h-6 w-11 shrink-0 rounded-full border border-white/10 transition-colors disabled:opacity-40"
      style={{ background: on ? "var(--color-primary)" : "rgba(255,255,255,0.08)" }}
    >
      <span className="absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white transition-all" style={{ left: on ? "1.35rem" : "0.15rem", width: "1.1rem", height: "1.1rem" }} />
    </button>
  );
}

/** Live service switches + spend caps. Every change is saved straight away (switches) or on Save (caps). */
export function SettingsForm({ initial }: { initial: SettingsView | null }) {
  const [view, setView] = useState<SettingsView | null>(initial);
  const [caps, setCaps] = useState({
    llmRequestsPerDay: String(initial?.settings.caps.llmRequestsPerDay ?? ""),
    ttsCharsPerMonth: String(initial?.settings.caps.ttsCharsPerMonth ?? ""),
    sttRequestsPerMonth: String(initial?.settings.caps.sttRequestsPerMonth ?? ""),
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(
    initial === null ? { text: "Settings are unavailable right now (database unreachable).", ok: false } : null
  );

  async function save(patch: object, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Couldn't save.");
      setView(body as SettingsView);
      setMessage({ text: success, ok: true });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Couldn't save.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  function flip(key: Toggle, next: boolean, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    void save({ [key]: next }, "Saved.");
  }

  function saveCaps() {
    const parsed = Object.fromEntries(Object.entries(caps).map(([k, v]) => [k, Number(v)]));
    void save({ caps: parsed }, "Limits saved.");
  }

  if (!view) {
    return <p role="alert" className="text-sm" style={{ color: "var(--color-error)" }}>{message?.text}</p>;
  }

  const { settings, locks, status, usage } = view;
  const [tone, tierLabel] = TIER[status.tier];
  const capRows = [
    { key: "llmRequestsPerDay", label: "AI answers per day", used: usage.llm, hint: "Resets daily. When reached, CORA switches to the fallback page." },
    { key: "ttsCharsPerMonth", label: "Spoken-reply characters per month", used: usage.tts, hint: "Resets monthly. When reached, voice pauses and chat continues as text." },
    { key: "sttRequestsPerMonth", label: "Voice-input requests per month", used: usage.stt, hint: "Resets monthly. When reached, voice pauses and chat continues as text." },
  ] as const;

  return (
    <div className="flex flex-col gap-4">
      <Card title="Right now">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={tone}>{tierLabel}</Badge>
          <span className="text-sm text-muted">
            {view.updatedAt ? `Last changed by ${view.updatedBy} on ${formatWhen(view.updatedAt)}` : "Using the server's default settings (never changed here)."}
          </span>
        </div>
      </Card>

      <Card title="Modes">
        <div className="flex flex-col gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-medium">Public voice</h3>
              <p className="mt-1 text-sm text-muted">
                Visitors can talk to CORA and hear spoken replies. Uses ElevenLabs credits — the same pool as the on-stage event mode.
                {view.voiceNeedsHumanCheck && " In production, voice only works while the human check is on."}
              </p>
              {settings.voiceEnabled && !status.voiceAvailable && (
                <p className="mt-1 text-xs" style={{ color: "#fbbf24" }}>
                  Switched on, but currently paused: {settings.maintenance ? "maintenance is on" : !view.humanCheckActive && view.voiceNeedsHumanCheck ? "the human check isn't active" : "a spend limit has been reached"}.
                </p>
              )}
            </div>
            <Switch label="Public voice" on={settings.voiceEnabled} disabled={busy} onClick={() => flip("voiceEnabled", !settings.voiceEnabled)} />
          </div>

          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-medium">Maintenance mode</h3>
              <p className="mt-1 text-sm text-muted">
                Pauses the public AI and shows visitors a page with the official links instead. Use it if something is wrong.
                The operator console and stage display keep working.
              </p>
              {locks.maintenanceForced && (
                <p className="mt-1 text-xs" style={{ color: "#fbbf24" }}>
                  Locked on by the server&apos;s CORA_MAINTENANCE_MODE setting — change it there to switch maintenance off.
                </p>
              )}
            </div>
            <Switch
              label="Maintenance mode"
              on={settings.maintenance}
              disabled={busy || locks.maintenanceForced}
              onClick={() =>
                flip(
                  "maintenance",
                  !settings.maintenance,
                  settings.maintenance ? undefined : "Turn maintenance mode ON? Visitors will see the fallback page and cannot chat until you turn it off."
                )
              }
            />
          </div>

          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-medium">Human check (Cloudflare Turnstile)</h3>
              <p className="mt-1 text-sm text-muted">
                A short check before visitors can chat. Switch it off only if Cloudflare is having an outage that locks people out — rate
                limits and spend caps still apply, but public voice stops working while it is off.
              </p>
              {!locks.humanCheckConfigured && (
                <p className="mt-1 text-xs" style={{ color: "#fbbf24" }}>Not configured on this server (no Turnstile keys), so there is nothing to switch.</p>
              )}
            </div>
            <Switch
              label="Human check"
              on={locks.humanCheckConfigured && settings.humanCheckEnabled}
              disabled={busy || !locks.humanCheckConfigured}
              onClick={() =>
                flip(
                  "humanCheckEnabled",
                  !settings.humanCheckEnabled,
                  settings.humanCheckEnabled ? "Turn the human check OFF? Bots will find it easier to use CORA, and public voice will stop working until it is back on." : undefined
                )
              }
            />
          </div>
        </div>
      </Card>

      <Card title="Spend limits">
        <div className="flex flex-col gap-4">
          {capRows.map((row) => (
            <label key={row.key} className="flex flex-col gap-1 text-sm">
              <span className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">{row.label}</span>
                <span className="font-mono text-xs text-muted">
                  used {row.used.toLocaleString()} of {settings.caps[row.key].toLocaleString()}
                </span>
              </span>
              <input
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={caps[row.key]}
                onChange={(e) => setCaps((c) => ({ ...c, [row.key]: e.target.value }))}
                className={`${INPUT} max-w-xs`}
              />
              <span className="text-xs text-muted">{row.hint}</span>
            </label>
          ))}
          <div>
            <button type="button" onClick={saveCaps} disabled={busy} className={BUTTON}>
              Save limits
            </button>
          </div>
        </div>
      </Card>

      {message && (
        <p role={message.ok ? "status" : "alert"} className="text-sm" style={{ color: message.ok ? "var(--color-muted)" : "var(--color-error)" }}>
          {message.text}
        </p>
      )}
    </div>
  );
}
