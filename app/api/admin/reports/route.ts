import { NextResponse } from "next/server";
import { getContainer } from "@/src/server/container";
import { authorize } from "@/src/server/auth/authorize";
import { apiError } from "@/src/server/http/apiResponse";

export async function GET(request: Request) {
  const auth = await authorize(request, "feedback");
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ reports: await getContainer().feedbackStore.list(100) });
  } catch {
    return apiError(503, "UNAVAILABLE", "The database is unavailable right now.");
  }
}
