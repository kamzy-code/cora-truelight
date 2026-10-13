import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { getAnnouncements } from "@/src/announcements/container";
import { isAnnouncementError } from "@/src/announcements/AnnouncementService";
import { announcementUpdateSchema } from "@/src/lib/schemas";
import { authorize } from "@/src/server/auth/authorize";
import { apiError } from "@/src/server/http/apiResponse";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, "announcements");
  if (!auth.ok || !auth.session) return auth.ok ? apiError(401, "UNAUTHORIZED", "Please sign in.") : auth.response;

  const parsed = announcementUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "BAD_REQUEST", parsed.error.issues[0]?.message ?? "Invalid request.");

  const { id } = await params;
  const { service } = getAnnouncements();
  try {
    const updated =
      "status" in parsed.data
        ? await service.setStatus(id, parsed.data.status, auth.session.email)
        : await service.update(id, parsed.data, auth.session.email);
    return NextResponse.json({ announcement: updated });
  } catch (error) {
    if (isAnnouncementError(error)) {
      return error.kind === "not_found" ? apiError(404, "NOT_FOUND", error.message) : apiError(400, "BAD_REQUEST", error.message);
    }
    logger.error("PATCH /api/admin/announcements/[id]", error);
    return apiError(503, "UNAVAILABLE", "Couldn't save the change. Please try again.");
  }
}
