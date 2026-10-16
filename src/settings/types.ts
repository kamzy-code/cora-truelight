export interface CapsSetting {
  llmRequestsPerDay: number;
  ttsCharsPerMonth: number;
  sttRequestsPerMonth: number;
}

/** The switches an admin can flip while CORA is running — no redeploy. */
export interface RuntimeSettings {
  /** Public voice (speech-to-text + spoken replies). */
  voiceEnabled: boolean;
  /** Pause the whole public AI and show the fallback page. */
  maintenance: boolean;
  /** Cloudflare Turnstile check. Only effective when Turnstile keys are configured. */
  humanCheckEnabled: boolean;
  caps: CapsSetting;
}

/** What gets saved: only the values an admin has actually changed (everything else follows the environment defaults). */
export interface StoredSettings {
  values: Partial<Omit<RuntimeSettings, "caps">> & { caps?: Partial<CapsSetting> };
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface SettingsPatch {
  voiceEnabled?: boolean;
  maintenance?: boolean;
  humanCheckEnabled?: boolean;
  caps?: Partial<CapsSetting>;
}

export interface SettingsStore {
  read(): Promise<StoredSettings | null>;
  write(settings: StoredSettings): Promise<void>;
}

/** The only thing hot paths (the budget, the guard) need — kept narrow so they never see how settings are stored. */
export interface SettingsReader {
  current(): Promise<RuntimeSettings>;
}

/** Facts about the deployment that settings cannot override. */
export interface EnvLocks {
  /** CORA_MAINTENANCE_MODE=true in the environment: maintenance cannot be switched off from the admin. */
  maintenanceForced: boolean;
  /** Turnstile keys exist, so the human check can be on at all. */
  humanCheckConfigured: boolean;
}
