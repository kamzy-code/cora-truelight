import { getDb } from "@/src/lib/mongodb";
import { MongoAuditLog, type AuditLog } from "@/src/server/audit/AuditLog";

declare global {
  var _coraAudit: AuditLog | undefined;
}

/** One audit log for the whole app — announcements, settings, team changes and sign-ins all land in the same trail. */
export function getAudit(): AuditLog {
  return (globalThis._coraAudit ??= new MongoAuditLog(getDb));
}
