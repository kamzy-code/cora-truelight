import { randomUUID } from "node:crypto";
import type { Announcement, AnnouncementStatus, AnnouncementStore } from "@/src/announcements/types";
import type { AuditLog } from "@/src/server/audit/AuditLog";

export class AnnouncementError extends Error {
  constructor(
    message: string,
    readonly kind: "not_found" | "invalid"
  ) {
    super(message);
    this.name = "AnnouncementError";
  }
}

/** Name-based check: `instanceof` breaks when a module is loaded twice (dev hot-reload, separate server bundles). */
export function isAnnouncementError(error: unknown): error is AnnouncementError {
  return error instanceof Error && error.name === "AnnouncementError";
}

export interface AnnouncementInput {
  title: string;
  body: string;
  /** ISO timestamp, or null/undefined for "until archived". */
  expiresAt?: string | null;
}

/**
 * The announcement use-cases: who may do what is decided by the caller
 * (permissions); this enforces the rules of the data itself — publication
 * time and author are always recorded, expiry must be in the future, and every
 * change leaves an audit entry.
 */
export class AnnouncementService {
  constructor(
    private readonly store: AnnouncementStore,
    private readonly audit: AuditLog,
    private readonly onChange: () => void = () => {},
    private readonly now: () => Date = () => new Date()
  ) {}

  list(): Promise<Announcement[]> {
    return this.store.list();
  }

  async create(input: AnnouncementInput, actor: string, publish: boolean): Promise<Announcement> {
    const at = this.now().toISOString();
    const announcement: Announcement = {
      id: randomUUID(),
      title: input.title.trim(),
      body: input.body.trim(),
      status: "draft",
      publishedAt: null,
      expiresAt: this.validExpiry(input.expiresAt),
      createdAt: at,
      createdBy: actor,
      updatedAt: at,
      updatedBy: actor,
    };
    if (publish) this.applyStatus(announcement, "published");
    await this.persist(announcement, actor, publish ? "announcement.publish" : "announcement.create");
    return announcement;
  }

  async update(id: string, input: AnnouncementInput, actor: string): Promise<Announcement> {
    const existing = await this.require(id);
    const updated: Announcement = {
      ...existing,
      title: input.title.trim(),
      body: input.body.trim(),
      expiresAt: this.validExpiry(input.expiresAt),
      updatedAt: this.now().toISOString(),
      updatedBy: actor,
    };
    await this.persist(updated, actor, "announcement.update");
    return updated;
  }

  async setStatus(id: string, status: AnnouncementStatus, actor: string): Promise<Announcement> {
    const existing = await this.require(id);
    const updated: Announcement = { ...existing, updatedAt: this.now().toISOString(), updatedBy: actor };
    this.applyStatus(updated, status);
    await this.persist(updated, actor, `announcement.${status}`);
    return updated;
  }

  /** Publishing stamps the publication time once; re-publishing an archived item restarts it. */
  private applyStatus(a: Announcement, status: AnnouncementStatus): void {
    if (status === "published") {
      if (a.expiresAt !== null && Date.parse(a.expiresAt) <= this.now().getTime()) {
        throw new AnnouncementError("The expiry time has already passed — extend it before publishing.", "invalid");
      }
      a.publishedAt = this.now().toISOString();
    }
    a.status = status;
  }

  private validExpiry(expiresAt: string | null | undefined): string | null {
    if (!expiresAt) return null;
    const t = Date.parse(expiresAt);
    if (Number.isNaN(t)) throw new AnnouncementError("Expiry is not a valid date/time.", "invalid");
    return new Date(t).toISOString();
  }

  private async require(id: string): Promise<Announcement> {
    const found = await this.store.get(id);
    if (!found) throw new AnnouncementError("Announcement not found.", "not_found");
    return found;
  }

  private async persist(a: Announcement, actor: string, action: string): Promise<void> {
    await this.store.save(a);
    this.onChange();
    await this.audit
      .record({ at: a.updatedAt, actor, action, entity: "announcement", entityId: a.id, summary: a.title })
      .catch((error) => console.error("audit: failed to record entry:", error)); // an audit hiccup must never undo a successful edit
  }
}
