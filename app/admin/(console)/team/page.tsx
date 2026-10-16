import { PageHeading } from "@/src/components/admin/ui";
import { TeamManager } from "@/src/components/admin/TeamManager";
import { requirePagePermission, safely } from "@/src/server/auth/pageGuard";
import { getTeam } from "@/src/team/container";

export default async function TeamPage() {
  const session = await requirePagePermission("team");
  const members = await safely(() => getTeam().service.list(), null);

  return (
    <div>
      <PageHeading title="Team">
        Everyone who can sign in to the admin. Each person gets their own passcode (or signs in with Google), so the activity log shows
        who did what. Passcodes are generated for you and shown only once. Deactivating someone cuts off their access immediately.
      </PageHeading>
      <TeamManager initial={members} currentUid={session.uid ?? null} />
    </div>
  );
}
