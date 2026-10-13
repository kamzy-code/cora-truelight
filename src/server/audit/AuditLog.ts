import type { Db } from "mongodb";

export interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  summary: string;
}

/** Who changed what, and when — kept for significant edits (announcements, sync) so mistakes can be traced and corrected. */
export interface AuditLog {
  record(entry: AuditEntry): Promise<void>;
  recent(limit: number): Promise<AuditEntry[]>;
}

export class MemoryAuditLog implements AuditLog {
  entries: AuditEntry[] = [];
  async record(entry: AuditEntry) {
    this.entries.unshift(entry);
  }
  async recent(limit: number) {
    return this.entries.slice(0, limit);
  }
}

export class MongoAuditLog implements AuditLog {
  constructor(private readonly getDb: () => Promise<Db>) {}
  async record(entry: AuditEntry): Promise<void> {
    await (await this.getDb()).collection("audit_log").insertOne({ ...entry });
  }
  async recent(limit: number): Promise<AuditEntry[]> {
    const docs = await (await this.getDb())
      .collection("audit_log")
      .find({}, { projection: { _id: 0 } })
      .sort({ at: -1 })
      .limit(limit)
      .toArray();
    return docs as unknown as AuditEntry[];
  }
}
