import { AnnouncementService } from "@/src/announcements/AnnouncementService";
import { CachingAnnouncementReader } from "@/src/announcements/CachingAnnouncementReader";
import { MongoAnnouncementStore } from "@/src/announcements/MongoAnnouncementStore";
import { getDb } from "@/src/lib/mongodb";
import type { AuditLog } from "@/src/server/audit/AuditLog";
import { getAudit } from "@/src/server/audit/container";

export interface AnnouncementsModule {
  service: AnnouncementService;
  /** What the agents read — cached, and resilient to a database outage. */
  reader: CachingAnnouncementReader;
  audit: AuditLog;
}

function build(): AnnouncementsModule {
  const store = new MongoAnnouncementStore(getDb);
  const reader = new CachingAnnouncementReader(store);
  const audit = getAudit();
  return { service: new AnnouncementService(store, audit, () => reader.invalidate()), reader, audit };
}

declare global {
  var _coraAnnouncements: AnnouncementsModule | undefined;
}

export function getAnnouncements(): AnnouncementsModule {
  return (globalThis._coraAnnouncements ??= build());
}
