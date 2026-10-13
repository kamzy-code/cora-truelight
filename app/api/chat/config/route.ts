import { NextResponse } from "next/server";
import { getContainer } from "@/src/server/container";

/** Tells the public page what it may offer right now (tier, voice, human-check) without shipping flags in the client bundle. */
export async function GET(request: Request) {
  const { publicGuard } = getContainer();
  const guard = await publicGuard.check(request, "read");
  if (!guard.ok) return guard.response;

  const status = await publicGuard.describe(guard.visitor);
  return NextResponse.json({
    tier: status.tier,
    voiceEnabled: status.voiceAvailable,
    verification: { ...status.verification, siteKey: process.env.TURNSTILE_SITE_KEY ?? null },
    contactEmail: process.env.CORA_CONTACT_EMAIL ?? null,
  });
}
