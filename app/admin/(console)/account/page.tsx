import { ChangePasscodeForm } from "@/src/components/admin/ChangePasscodeForm";
import { Card, PageHeading } from "@/src/components/admin/ui";
import { getSession } from "@/src/server/auth/authorize";
import { redirect } from "next/navigation";

export default async function AccountPage() {
  const session = await getSession();
  if (!session) redirect("/admin/login");

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <PageHeading title="My account" />
      <Card>
        <p className="text-sm">
          Signed in as <strong>{session.email}</strong> · {session.role}
        </p>
        <p className="mt-1 text-xs text-muted">
          Signed in with {session.provider === "google" ? "Google" : session.provider === "team" ? "your passcode" : "the shared event passcode"}. Sessions last 8 hours.
        </p>
      </Card>
      {session.uid ? (
        <ChangePasscodeForm />
      ) : (
        <p className="text-sm text-muted">This sign-in has no personal passcode to change. Ask an admin to add you under Team.</p>
      )}
    </div>
  );
}
