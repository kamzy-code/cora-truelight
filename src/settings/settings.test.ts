import { describe, expect, it, vi } from "vitest";
import { CachingSettingsReader } from "@/src/settings/CachingSettingsReader";
import { MemorySettingsStore } from "@/src/settings/MemorySettingsStore";
import { isSettingsError, SettingsError, SettingsService } from "@/src/settings/SettingsService";
import type { EnvLocks, RuntimeSettings } from "@/src/settings/types";
import { MemoryAuditLog } from "@/src/server/audit/AuditLog";

const DEFAULTS: RuntimeSettings = {
  voiceEnabled: false,
  maintenance: false,
  humanCheckEnabled: true,
  caps: { llmRequestsPerDay: 1000, ttsCharsPerMonth: 3000, sttRequestsPerMonth: 100 },
};

function make(locks: Partial<EnvLocks> = {}, defaults: RuntimeSettings = DEFAULTS) {
  const store = new MemorySettingsStore();
  const audit = new MemoryAuditLog();
  const onChange = vi.fn();
  const lockState: EnvLocks = { maintenanceForced: false, humanCheckConfigured: true, ...locks };
  const service = new SettingsService(store, audit, { defaults: () => defaults, locks: () => lockState }, onChange, () => new Date("2026-11-11T10:00:00Z"));
  return { service, store, audit, onChange };
}

describe("SettingsService", () => {
  it("starts from the environment defaults (voice off), with no author", async () => {
    const e = await make().service.effective();
    expect(e.settings).toEqual(DEFAULTS);
    expect(e.updatedBy).toBeNull();
  });

  it("applies changes over the defaults and records who/when, leaving untouched values alone", async () => {
    const { service } = make();
    const e = await service.update({ voiceEnabled: true, caps: { ttsCharsPerMonth: 9000 } }, "grace");
    expect(e.settings.voiceEnabled).toBe(true);
    expect(e.settings.caps).toEqual({ llmRequestsPerDay: 1000, ttsCharsPerMonth: 9000, sttRequestsPerMonth: 100 });
    expect(e.updatedBy).toBe("grace");
    expect(e.updatedAt).toBe("2026-11-11T10:00:00.000Z");
  });

  it("audits a readable before→after summary, and notifies the cache", async () => {
    const { service, audit, onChange } = make();
    await service.update({ maintenance: true, caps: { llmRequestsPerDay: 50 } }, "grace");
    expect(audit.entries[0]).toMatchObject({ actor: "grace", action: "settings.update", entity: "settings" });
    expect(audit.entries[0].summary).toContain("maintenance: off → on");
    expect(audit.entries[0].summary).toContain("daily AI requests: 1000 → 50");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("does nothing — no write, no audit entry — when the patch changes nothing", async () => {
    const { service, audit, onChange } = make();
    await service.update({ voiceEnabled: false, caps: { ttsCharsPerMonth: 3000 } }, "grace");
    expect(audit.entries).toHaveLength(0);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps maintenance ON when the environment forces it, and refuses to switch it off", async () => {
    const { service } = make({ maintenanceForced: true });
    expect((await service.effective()).settings.maintenance).toBe(true);
    await expect(service.update({ maintenance: false }, "grace")).rejects.toMatchObject({ kind: "locked" });
    // even a stored 'off' from before the lock existed can't override it
    expect((await service.effective()).settings.maintenance).toBe(true);
  });

  it("refuses to switch the human check on when Turnstile isn't configured, but allows switching it off", async () => {
    const { service } = make({ humanCheckConfigured: false }, { ...DEFAULTS, humanCheckEnabled: false });
    await expect(service.update({ humanCheckEnabled: true }, "grace")).rejects.toThrow(SettingsError);
    const configured = make({ humanCheckConfigured: true });
    expect((await configured.service.update({ humanCheckEnabled: false }, "grace")).settings.humanCheckEnabled).toBe(false);
  });

  it("validates caps: whole numbers from 0 up to a sane ceiling, known keys only", async () => {
    const { service } = make();
    for (const bad of [-1, 1.5, 10_000_001, Number.NaN]) {
      await expect(service.update({ caps: { ttsCharsPerMonth: bad } }, "g")).rejects.toThrow(/whole number/);
    }
    await expect(service.update({ caps: { bogus: 1 } as never }, "g")).rejects.toThrow(/Unknown cap/);
    expect((await service.update({ caps: { ttsCharsPerMonth: 0 } }, "g")).settings.caps.ttsCharsPerMonth).toBe(0); // 0 = pause voice spending
  });

  it("recognises its errors by name, across module boundaries", () => {
    expect(isSettingsError(new SettingsError("x", "invalid"))).toBe(true);
    expect(isSettingsError(new Error("x"))).toBe(false);
  });

  it("does not fail a saved change if the audit log is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const store = new MemorySettingsStore();
    const service = new SettingsService(
      store,
      { record: async () => { throw new Error("db"); }, recent: async () => [] },
      { defaults: () => DEFAULTS, locks: () => ({ maintenanceForced: false, humanCheckConfigured: true }) }
    );
    expect((await service.update({ voiceEnabled: true }, "g")).settings.voiceEnabled).toBe(true);
  });
});

describe("CachingSettingsReader", () => {
  it("caches within the TTL, refetches after, and invalidate() forces a refetch", async () => {
    let t = 0;
    const inner = { current: vi.fn(async () => DEFAULTS) };
    const reader = new CachingSettingsReader(inner, () => DEFAULTS, 1000, () => t);
    await reader.current();
    await reader.current();
    expect(inner.current).toHaveBeenCalledTimes(1);
    t = 1001;
    await reader.current();
    expect(inner.current).toHaveBeenCalledTimes(2);
    reader.invalidate();
    await reader.current();
    expect(inner.current).toHaveBeenCalledTimes(3);
  });

  it("on a database failure keeps the last known settings; with none yet it falls back to the environment defaults", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let t = 0;
    const saved = { ...DEFAULTS, voiceEnabled: true };
    const inner = { current: vi.fn().mockResolvedValueOnce(saved).mockRejectedValue(new Error("down")) };
    const reader = new CachingSettingsReader(inner, () => DEFAULTS, 10, () => t);
    expect(await reader.current()).toBe(saved);
    t = 100;
    expect(await reader.current()).toBe(saved); // stale beats guessing
    const cold = new CachingSettingsReader({ current: async () => { throw new Error("down"); } }, () => DEFAULTS, 10, () => 0);
    expect(await cold.current()).toBe(DEFAULTS); // never silently turns voice on
  });
});
