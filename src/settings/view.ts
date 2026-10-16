import { isProduction } from "@/src/config/env";
import { getContainer } from "@/src/server/container";
import type { ServiceStatus } from "@/src/server/budget/ServiceBudget";
import { getSettings } from "@/src/settings/container";
import type { EffectiveSettings } from "@/src/settings/SettingsService";

export interface SettingsView extends EffectiveSettings {
  /** What is actually happening right now, as a result of the switches AND the spend so far. */
  status: ServiceStatus;
  usage: { llm: number; tts: number; stt: number };
  /** In production voice is only allowed while the human check is in force. */
  voiceNeedsHumanCheck: boolean;
  humanCheckActive: boolean;
}

/** One shape for the admin Settings page (server-rendered) and the settings API, so they can never disagree. */
export async function buildSettingsView(effective?: EffectiveSettings): Promise<SettingsView> {
  const { budget, humanCheckActive } = getContainer();
  const [settings, status, usage, humanOn] = await Promise.all([
    effective ?? getSettings().service.effective(),
    budget.status(),
    budget.usage(),
    humanCheckActive(),
  ]);
  return { ...settings, status, usage, voiceNeedsHumanCheck: isProduction(), humanCheckActive: humanOn };
}
