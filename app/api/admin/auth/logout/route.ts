import { NextResponse } from "next/server";
import { endSession } from "@/src/server/auth/sessionCookie";

export async function POST() {
  await endSession();
  return NextResponse.json({ signedOut: true });
}
