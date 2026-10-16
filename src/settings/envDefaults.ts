import type { EnvLike } from "@/src/config/env";
import { boolEnv } from "@/src/config/env";
import { getBudgetCaps } from "@/src/config/limits";
import type { EnvLocks, RuntimeSettings } from "@/src/settings/types";

/** What CORA does before an admin changes anything: the environment decides. Voice ships off. */
export function envDefaults(): RuntimeSettings {
  return {
    voiceEnabled: boolEnv("PUBLIC_VOICE_ENABLED"),
    maintenance: boolEnv("CORA_MAINTENANCE_MODE"),
    humanCheckEnabled: true,
    caps: getBudgetCaps(),
  };
}

export function envLocks(env: EnvLike = process.env): EnvLocks {
  return {
    maintenanceForced: (env.CORA_MAINTENANCE_MODE ?? "").toLowerCase() === "true",
    humanCheckConfigured: Boolean(env.TURNSTILE_SECRET_KEY),
  };
}
