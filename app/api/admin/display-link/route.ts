import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { DISPLAY_TTL_DAYS, issueDisplayToken } from "@/src/server/auth/displayKey";
import { appOrigin } from "@/src/server/auth/providers";

/** Mints a view-only link for the projector / OBS browser source (which can't sign in). */
export async function POST(request: Request) {
  const auth = await authorize(request, "users");
  if (!auth.ok) return auth.response;

  const url = new URL("/display", appOrigin(request));
  url.searchParams.set("token", issueDisplayToken());
  return NextResponse.json({ url: url.toString(), expiresInDays: DISPLAY_TTL_DAYS });
}
