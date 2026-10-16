import { PageHeading } from "@/src/components/admin/ui";
import { SettingsForm } from "@/src/components/admin/SettingsForm";
import { requirePagePermission, safely } from "@/src/server/auth/pageGuard";
import { buildSettingsView } from "@/src/settings/view";

export default async function SettingsPage() {
  await requirePagePermission("settings");
  const view = await safely(() => buildSettingsView(), null);

  return (
    <div>
      <PageHeading title="Settings">
        Switch CORA&apos;s public modes and spend limits while it&apos;s running — no redeploy. Changes apply within seconds
        and are recorded in the activity log. The event runtime (operator console and stage display) is not affected by these.
      </PageHeading>
      <SettingsForm initial={view} />
    </div>
  );
}
