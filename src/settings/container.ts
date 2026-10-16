import { getDb } from "@/src/lib/mongodb";
import { getAudit } from "@/src/server/audit/container";
import { CachingSettingsReader } from "@/src/settings/CachingSettingsReader";
import { envDefaults, envLocks } from "@/src/settings/envDefaults";
import { MongoSettingsStore } from "@/src/settings/MongoSettingsStore";
import { SettingsService } from "@/src/settings/SettingsService";

export interface SettingsModule {
  service: SettingsService;
  /** What the hot paths read: cached, and safe if the database is down. */
  reader: CachingSettingsReader;
}

function build(): SettingsModule {
  const reader: CachingSettingsReader = new CachingSettingsReader(
    { current: () => service.current() },
    envDefaults
  );
  const service: SettingsService = new SettingsService(
    new MongoSettingsStore(getDb),
    getAudit(),
    { defaults: envDefaults, locks: () => envLocks() },
    () => reader.invalidate()
  );
  return { service, reader };
}

declare global {
  var _coraSettings: SettingsModule | undefined;
}

export function getSettings(): SettingsModule {
  return (globalThis._coraSettings ??= build());
}
