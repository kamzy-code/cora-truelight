import { Badge, Card, formatWhen, PageHeading } from "@/src/components/admin/ui";
import { SyncButton } from "@/src/components/admin/SyncButton";
import { getKnowledgeStatus } from "@/src/knowledge/status";
import { requirePagePermission } from "@/src/server/auth/pageGuard";

const KIND_LABELS = { page: "Website pages", sermon: "Sermon recordings", reviewed: "Reviewed documents", document: "Uploaded files" } as const;

export default async function KnowledgePage() {
  await requirePagePermission("knowledge");
  const status = await getKnowledgeStatus();
  const run = status.lastRun;

  return (
    <div className="flex flex-col gap-4">
      <PageHeading title="Knowledge">
        What CORA knows. The website is read from its code, and reviewed documents (in the repo&apos;s knowledge/ folder) take
        priority over anything extracted from the site.
      </PageHeading>

      {status.problem && (
        <p role="alert" className="text-sm" style={{ color: "var(--color-error)" }}>
          Couldn&apos;t read sync status: {status.problem}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card title="Documents">
          <p className="text-2xl font-semibold">{status.totalDocuments}</p>
          <p className="text-xs text-muted">{status.totalChunks} searchable passages</p>
        </Card>
        <Card title="By type">
          <ul className="text-sm">
            {(Object.keys(KIND_LABELS) as (keyof typeof KIND_LABELS)[]).map((k) => (
              <li key={k} className="flex justify-between text-muted">
                <span>{KIND_LABELS[k]}</span>
                <span className="text-text">{status.byKind[k] ?? 0}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Last sync">
          {run ? (
            <>
              <Badge tone={run.status === "ok" ? "good" : run.status === "partial" ? "warn" : "bad"}>{run.status}</Badge>
              <p className="mt-2 text-xs text-muted">{formatWhen(run.finishedAt)}</p>
              <p className="text-xs text-muted">
                +{run.counts.added} new · {run.counts.updated} updated · {run.counts.removed} removed · {run.counts.failed} failed
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">Never synced.</p>
          )}
        </Card>
      </div>

      {run && run.errors.length > 0 && (
        <Card title="Sync problems">
          <ul className="flex flex-col gap-1 text-sm">
            {run.errors.map((e, i) => (
              <li key={i} className="text-muted">
                <span className="font-mono text-xs text-text">{e.scope}</span> — {e.message}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">
            A source that fails to read keeps its existing knowledge — nothing is deleted because of a temporary error.
          </p>
        </Card>
      )}

      <SyncButton />
    </div>
  );
}
