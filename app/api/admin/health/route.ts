import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { runHealthChecks } from "@/src/server/health";
import { buildHealthChecks } from "@/src/server/healthChecks";

export async function GET(request: Request) {
  const auth = await authorize(request, "knowledge");
  if (!auth.ok) return auth.response;
  return NextResponse.json(await runHealthChecks(await buildHealthChecks()));
}
