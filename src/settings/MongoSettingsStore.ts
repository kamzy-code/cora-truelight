import type { Db } from "mongodb";
import type { SettingsStore, StoredSettings } from "@/src/settings/types";

const ID = "runtime";

export class MongoSettingsStore implements SettingsStore {
  constructor(private readonly getDb: () => Promise<Db>) {}

  async read(): Promise<StoredSettings | null> {
    const doc = await (await this.getDb()).collection("settings").findOne({ _id: ID as unknown as never });
    return doc ? { values: doc.values ?? {}, updatedAt: doc.updatedAt ?? null, updatedBy: doc.updatedBy ?? null } : null;
  }

  async write(settings: StoredSettings): Promise<void> {
    await (await this.getDb()).collection("settings").replaceOne({ _id: ID as unknown as never }, { ...settings }, { upsert: true });
  }
}
