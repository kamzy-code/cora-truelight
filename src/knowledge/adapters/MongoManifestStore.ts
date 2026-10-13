import type { Db } from "mongodb";
import { EMPTY_MANIFEST, type Manifest, type ManifestEntry, type ManifestStore } from "@/src/knowledge/types";

const COLLECTION = "knowledge_manifest";
const DOC_ID = "manifest";

/** Entries are stored as an array, not an object keyed by docId: ids contain dots/slashes, which make poor Mongo field names. Manifest in Mongo — lets a CI job (which writes it) and the admin UI (which reads it) share status with no shared disk. */
export class MongoManifestStore implements ManifestStore {
  constructor(private readonly getDb: () => Promise<Db>) {}

  async read(): Promise<Manifest> {
    const doc = await (await this.getDb()).collection(COLLECTION).findOne({ _id: DOC_ID as unknown as never });
    if (!doc) return { ...EMPTY_MANIFEST, entries: {} };
    const list = (doc.entries as ManifestEntry[] | undefined) ?? [];
    return { entries: Object.fromEntries(list.map((e) => [e.docId, e])), lastRun: (doc.lastRun as Manifest["lastRun"]) ?? null };
  }

  async write(manifest: Manifest): Promise<void> {
    await (await this.getDb())
      .collection(COLLECTION)
      .replaceOne({ _id: DOC_ID as unknown as never }, { entries: Object.values(manifest.entries), lastRun: manifest.lastRun }, { upsert: true });
  }
}
