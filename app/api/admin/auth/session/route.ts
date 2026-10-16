import { NextResponse } from "next/server";
import { getSession } from "@/src/server/auth/authorize";
import { googleConfig, passcodeEnabled } from "@/src/server/auth/providers";
import { getTeam } from "@/src/team/container";

/** Who is signed in (if anyone) and which sign-in methods exist — what the login page needs. */
export async function GET() {
  const session = await getSession();
  return NextResponse.json({
    session: session && { email: session.email, role: session.role, provider: session.provider },
    providers: {
      google: googleConfig() !== null,
      passcode: passcodeEnabled(),
      // Whether anyone has a team passcode (decides whether to show the username box). A database hiccup just hides it.
      team: await getTeam().service.count().then((n) => n > 0, () => false),
    },
  });
}
