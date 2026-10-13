import { NextResponse } from "next/server";
import { runHealthChecks } from "@/src/server/health";
import { buildHealthChecks } from "@/src/server/healthChecks";
import { getContainer } from "@/src/server/container";

/** Uptime-monitor endpoint: up/down only — no dependency names or details are exposed publicly. */
export async function GET(request: Request) {
  const guard = await getContainer().publicGuard.check(request, "read");
  if (!guard.ok) return guard.response;

  const report = await runHealthChecks(await buildHealthChecks());
  return NextResponse.json({ status: report.ok ? "ok" : "degraded" }, { status: report.ok ? 200 : 503 });
}
