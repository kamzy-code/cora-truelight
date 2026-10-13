import { NextResponse } from "next/server";
import { reportStatusSchema } from "@/src/lib/schemas";
import { getContainer } from "@/src/server/container";
import { authorize } from "@/src/server/auth/authorize";
import { apiError } from "@/src/server/http/apiResponse";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, "feedback");
  if (!auth.ok) return auth.response;

  const parsed = reportStatusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "BAD_REQUEST", "Invalid status.");

  try {
    const { id } = await params;
    const found = await getContainer().feedbackStore.setStatus(id, parsed.data.status);
    return found ? NextResponse.json({ updated: true }) : apiError(404, "NOT_FOUND", "Report not found.");
  } catch {
    return apiError(503, "UNAVAILABLE", "Couldn't update the report.");
  }
}
