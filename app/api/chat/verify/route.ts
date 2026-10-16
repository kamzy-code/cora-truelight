import { NextResponse } from "next/server";
import { chatVerifySchema } from "@/src/lib/schemas";
import { apiError } from "@/src/server/http/apiResponse";
import { getContainer } from "@/src/server/container";
import { issueHumanCookie } from "@/src/server/security/humanSession";

/** Exchanges a solved Turnstile challenge for a short-lived, visitor-bound "human" cookie. */
export async function POST(request: Request) {
  const parsed = chatVerifySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "BAD_REQUEST", "Invalid request body.");

  const { publicGuard, botVerifier, humanCheckActive } = getContainer();
  const guard = await publicGuard.check(request, "verify");
  if (!guard.ok) return guard.response;

  if (!(await humanCheckActive())) return NextResponse.json({ verified: true });
  if (!(await botVerifier.verify(parsed.data.token, guard.ip))) {
    return apiError(403, "VERIFICATION_REQUIRED", "That check didn't pass — please try again.");
  }
  await issueHumanCookie(guard.visitor.id);
  return NextResponse.json({ verified: true });
}
