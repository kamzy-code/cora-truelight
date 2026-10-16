import type { SettingsStore, StoredSettings } from "@/src/settings/types";

export class MemorySettingsStore implements SettingsStore {
  private value: StoredSettings | null = null;
  async read() {
    return this.value ? structuredClone(this.value) : null;
  }
  async write(settings: StoredSettings) {
    this.value = structuredClone(settings);
  }
}
