import { NextResponse } from "next/server";
import { settingsPatchSchema } from "@/src/lib/schemas";
import { logger } from "@/src/lib/logger";
import { authorize } from "@/src/server/auth/authorize";
import { apiError } from "@/src/server/http/apiResponse";
import { getSettings } from "@/src/settings/container";
import { isSettingsError } from "@/src/settings/SettingsService";
import { buildSettingsView } from "@/src/settings/view";

export async function GET(request: Request) {
  const auth = await authorize(request, "settings");
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json(await buildSettingsView());
  } catch (error) {
    logger.error("GET /api/admin/settings", error);
    return apiError(503, "UNAVAILABLE", "Settings are unavailable right now (database unreachable).");
  }
}

export async function PATCH(request: Request) {
  const auth = await authorize(request, "settings");
  if (!auth.ok || !auth.session) return auth.ok ? apiError(401, "UNAUTHORIZED", "Please sign in.") : auth.response;

  const parsed = settingsPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "BAD_REQUEST", parsed.error.issues[0]?.message ?? "Invalid request.");

  try {
    const effective = await getSettings().service.update(parsed.data, auth.session.email);
    return NextResponse.json(await buildSettingsView(effective));
  } catch (error) {
    if (isSettingsError(error)) return apiError(error.kind === "locked" ? 409 : 400, "BAD_REQUEST", error.message);
    logger.error("PATCH /api/admin/settings", error);
    return apiError(503, "UNAVAILABLE", "Couldn't save the settings. Please try again.");
  }
}
