import { redirect } from "next/navigation";
import Link from "next/link";
import { DisplayLinkMaker } from "@/src/components/admin/DisplayLinkMaker";
import { getSession } from "@/src/server/auth/authorize";
import { can } from "@/src/server/auth/permissions";

export default async function EventTools() {
  const session = await getSession();
  if (!session || !can(session.role, "operator")) redirect("/admin");

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="font-medium">Operator console &amp; stage display</h2>
        <p className="mt-1 text-sm text-muted">
          The prerecorded library and live-AI console used on event day. Open both in this browser, or give the projector
          a display link below.
        </p>
        <div className="mt-3 flex gap-3 text-sm">
          <Link href="/operator" className="rounded-full border border-white/10 px-4 py-2 hover:border-primary/60">
            Open operator console
          </Link>
          <Link href="/display" className="rounded-full border border-white/10 px-4 py-2 hover:border-primary/60">
            Open stage display
          </Link>
        </div>
      </section>
      <DisplayLinkMaker />
    </div>
  );
}
