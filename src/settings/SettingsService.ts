import type { AuditLog } from "@/src/server/audit/AuditLog";
import type {
  EnvLocks,
  RuntimeSettings,
  SettingsPatch,
  SettingsReader,
  SettingsStore,
} from "@/src/settings/types";

export class SettingsError extends Error {
  constructor(
    message: string,
    readonly kind: "invalid" | "locked"
  ) {
    super(message);
    this.name = "SettingsError";
  }
}

/** Name-based check: `instanceof` is unreliable when a module is loaded twice (dev reloads, separate bundles). */
export function isSettingsError(error: unknown): error is SettingsError {
  return error instanceof Error && error.name === "SettingsError";
}

export interface EffectiveSettings {
  settings: RuntimeSettings;
  locks: EnvLocks;
  updatedAt: string | null;
  updatedBy: string | null;
}

const MAX_CAP = 10_000_000;
const CAP_LABELS = {
  llmRequestsPerDay: "daily AI requests",
  ttsCharsPerMonth: "monthly voice characters",
  sttRequestsPerMonth: "monthly voice-input requests",
} as const;

/**
 * Runtime settings = environment defaults, overridden by whatever an admin
 * has saved — with the environment keeping the last word where safety needs
 * it (a maintenance switch forced on in the environment can't be switched off
 * from the admin). Every real change is validated and audited.
 */
export class SettingsService implements SettingsReader {
  constructor(
    private readonly store: SettingsStore,
    private readonly audit: AuditLog,
    private readonly env: { defaults: () => RuntimeSettings; locks: () => EnvLocks },
    private readonly onChange: () => void = () => {},
    private readonly now: () => Date = () => new Date()
  ) {}

  async effective(): Promise<EffectiveSettings> {
    const stored = await this.store.read();
    const defaults = this.env.defaults();
    const locks = this.env.locks();
    const v = stored?.values ?? {};
    const settings: RuntimeSettings = {
      voiceEnabled: v.voiceEnabled ?? defaults.voiceEnabled,
      maintenance: locks.maintenanceForced ? true : (v.maintenance ?? defaults.maintenance),
      humanCheckEnabled: v.humanCheckEnabled ?? defaults.humanCheckEnabled,
      caps: { ...defaults.caps, ...(v.caps ?? {}) },
    };
    return { settings, locks, updatedAt: stored?.updatedAt ?? null, updatedBy: stored?.updatedBy ?? null };
  }

  async current(): Promise<RuntimeSettings> {
    return (await this.effective()).settings;
  }

  async update(patch: SettingsPatch, actor: string): Promise<EffectiveSettings> {
    const before = await this.effective();
    this.validate(patch, before.locks);

    const next = (await this.store.read()) ?? { values: {}, updatedAt: null, updatedBy: null };
    const changes: string[] = [];
    const set = <K extends "voiceEnabled" | "maintenance" | "humanCheckEnabled">(key: K, label: string) => {
      const value = patch[key];
      if (value === undefined || value === before.settings[key]) return;
      next.values[key] = value;
      changes.push(`${label}: ${before.settings[key] ? "on" : "off"} → ${value ? "on" : "off"}`);
    };
    set("voiceEnabled", "voice");
    set("maintenance", "maintenance");
    set("humanCheckEnabled", "human check");
    for (const key of Object.keys(CAP_LABELS) as (keyof typeof CAP_LABELS)[]) {
      const value = patch.caps?.[key];
      if (value === undefined || value === before.settings.caps[key]) continue;
      next.values.caps = { ...(next.values.caps ?? {}), [key]: value };
      changes.push(`${CAP_LABELS[key]}: ${before.settings.caps[key]} → ${value}`);
    }
    if (changes.length === 0) return before; // nothing actually changed: no write, no audit noise

    const at = this.now().toISOString();
    await this.store.write({ values: next.values, updatedAt: at, updatedBy: actor });
    this.onChange();
    await this.audit
      .record({ at, actor, action: "settings.update", entity: "settings", entityId: "runtime", summary: changes.join("; ") })
      .catch((error) => console.error("audit: failed to record settings change:", error)); // never undo a saved change over a log hiccup
    return this.effective();
  }

  private validate(patch: SettingsPatch, locks: EnvLocks): void {
    if (patch.maintenance === false && locks.maintenanceForced) {
      throw new SettingsError("Maintenance is forced on by the server's CORA_MAINTENANCE_MODE setting — change it there.", "locked");
    }
    if (patch.humanCheckEnabled === true && !locks.humanCheckConfigured) {
      throw new SettingsError("The human check isn't configured (no Turnstile keys), so it can't be switched on here.", "invalid");
    }
    for (const [key, value] of Object.entries(patch.caps ?? {})) {
      if (!(key in CAP_LABELS)) throw new SettingsError(`Unknown cap: ${key}`, "invalid");
      if (!Number.isInteger(value) || value < 0 || value > MAX_CAP) {
        throw new SettingsError(`${CAP_LABELS[key as keyof typeof CAP_LABELS]} must be a whole number between 0 and ${MAX_CAP.toLocaleString()}.`, "invalid");
      }
    }
  }
}
