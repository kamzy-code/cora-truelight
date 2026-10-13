import { NextResponse } from "next/server";
import { isPublicVoiceEnabled } from "@/src/lib/publicChat";

/** Lets the public page decide whether to show voice controls at all, without shipping the flag in the client bundle. */
export async function GET() {
  return NextResponse.json({ voiceEnabled: isPublicVoiceEnabled() });
}
