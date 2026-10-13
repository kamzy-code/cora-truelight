import Link from "next/link";
import { getAnnouncements } from "@/src/announcements/container";
import { selectActive } from "@/src/announcements/types";
import { Badge, Card, formatWhen, PageHeading } from "@/src/components/admin/ui";
import { getKnowledgeStatus } from "@/src/knowledge/status";
import { getContainer } from "@/src/server/container";
import { safely } from "@/src/server/auth/pageGuard";
import { runHealthChecks } from "@/src/server/health";
import { buildHealthChecks } from "@/src/server/healthChecks";

export default async function AdminHome() {
  const { budget, feedbackStore } = getContainer();
  const { service, audit } = getAnnouncements();

  const [status, knowledge, announcements, reports, activity, health] = await Promise.all([
    safely(() => budget.status(), { tier: "offline" as const, voiceAvailable: false }),
    getKnowledgeStatus(),
    safely(() => service.list(), null),
    safely(() => feedbackStore.list(100), null),
    safely(() => audit.recent(8), null),
    safely(async () => runHealthChecks(await buildHealthChecks()), null),
  ]);
  const live = announcements ? selectActive(announcements, new Date()).length : null;
  const newReports = reports ? reports.filter((r) => r.status === "new").length : null;

  return (
    <div className="flex flex-col gap-4">
      <PageHeading title="Overview">What CORA is doing right now.</PageHeading>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card title="Service">
          <Badge tone={status.tier === "full" ? "good" : status.tier === "text_only" ? "warn" : "bad"}>
            {status.tier === "full" ? "Full" : status.tier === "text_only" ? "Text only" : "Offline"}
          </Badge>
          <p className="mt-2 text-xs text-muted">Voice {status.voiceAvailable ? "available" : "off"}</p>
        </Card>
        <Card title="Knowledge">
          <p className="text-2xl font-semibold">{knowledge.totalDocuments}</p>
          <p className="text-xs text-muted">documents · last sync {formatWhen(knowledge.lastRun?.finishedAt)}</p>
        </Card>
        <Card title="Live announcements">
          <p className="text-2xl font-semibold">{live ?? "—"}</p>
          <Link href="/admin/announcements" className="text-xs text-primary">Manage</Link>
        </Card>
        <Card title="Reports to review">
          <p className="text-2xl font-semibold">{newReports ?? "—"}</p>
          <Link href="/admin/reports" className="text-xs text-primary">Review</Link>
        </Card>
      </div>

      <Card title="System checks">
        {health === null ? (
          <p className="text-sm text-muted">Health checks couldn&apos;t run.</p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-sm">
            {[...health.checks].sort((a, b) => Number(a.ok) - Number(b.ok)).map((c) => (
              <li key={c.name} className="flex flex-wrap items-center gap-2">
                <Badge tone={c.ok ? "good" : c.critical ? "bad" : "warn"}>{c.ok ? "ok" : c.critical ? "down" : "attention"}</Badge>
                <span>{c.name}</span>
                {!c.ok && c.detail && <span className="text-xs text-muted">— {c.detail}</span>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Recent activity">
        {activity === null ? (
          <p className="text-sm text-muted">Activity is unavailable (database unreachable).</p>
        ) : activity.length === 0 ? (
          <p className="text-sm text-muted">Nothing yet.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {activity.map((a, i) => (
              <li key={i} className="flex flex-wrap gap-x-3 text-muted">
                <span className="font-mono text-xs">{formatWhen(a.at)}</span>
                <span className="text-text">{a.actor}</span>
                <span>{a.action.replace(".", " → ")}</span>
                <span className="truncate">{a.summary}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
