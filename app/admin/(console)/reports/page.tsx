import { PageHeading } from "@/src/components/admin/ui";
import { ReportList } from "@/src/components/admin/ReportList";
import { getContainer } from "@/src/server/container";
import { requirePagePermission, safely } from "@/src/server/auth/pageGuard";

export default async function ReportsPage() {
  await requirePagePermission("feedback");
  const reports = await safely(() => getContainer().feedbackStore.list(100), null);

  return (
    <div>
      <PageHeading title="Reports">
        Answers visitors flagged as wrong. Fix the cause at the source — update the website, the reviewed knowledge, or post an
        announcement — then mark the report reviewed.
      </PageHeading>
      <ReportList initial={reports} />
    </div>
  );
}
