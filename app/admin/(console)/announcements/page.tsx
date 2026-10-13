import { getAnnouncements } from "@/src/announcements/container";
import { AnnouncementManager } from "@/src/components/admin/AnnouncementManager";
import { PageHeading } from "@/src/components/admin/ui";
import { requirePagePermission, safely } from "@/src/server/auth/pageGuard";

export default async function AnnouncementsPage() {
  await requirePagePermission("announcements");
  const initial = await safely(() => getAnnouncements().service.list(), null);

  return (
    <div>
      <PageHeading title="Announcements">
        Short notices for time-sensitive changes — a session moved, a room changed. While published, CORA treats them as the
        most up-to-date information and they override older details. They stop automatically at their expiry time.
      </PageHeading>
      <AnnouncementManager initial={initial} />
    </div>
  );
}
