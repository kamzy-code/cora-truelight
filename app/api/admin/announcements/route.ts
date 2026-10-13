import { NextResponse } from "next/server";
import { logger } from "@/src/lib/logger";
import { getAnnouncements } from "@/src/announcements/container";
import { isAnnouncementError } from "@/src/announcements/AnnouncementService";
import { announcementCreateSchema } from "@/src/lib/schemas";
import { authorize } from "@/src/server/auth/authorize";
import { apiError } from "@/src/server/http/apiResponse";

export async function GET(request: Request) {
  const auth = await authorize(request, "announcements");
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ announcements: await getAnnouncements().service.list() });
  } catch {
    return apiError(503, "UNAVAILABLE", "The database is unavailable right now.");
  }
}

export async function POST(request: Request) {
  const auth = await authorize(request, "announcements");
  if (!auth.ok || !auth.session) return auth.ok ? apiError(401, "UNAUTHORIZED", "Please sign in.") : auth.response;

  const parsed = announcementCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "BAD_REQUEST", parsed.error.issues[0]?.message ?? "Invalid request.");

  try {
    const { publish, ...input } = parsed.data;
    const created = await getAnnouncements().service.create(input, auth.session.email, publish === true);
    return NextResponse.json({ announcement: created }, { status: 201 });
  } catch (error) {
    if (isAnnouncementError(error)) return apiError(400, "BAD_REQUEST", error.message);
    logger.error("POST /api/admin/announcements", error);
    return apiError(503, "UNAVAILABLE", "Couldn't save the announcement. Please try again.");
  }
}
