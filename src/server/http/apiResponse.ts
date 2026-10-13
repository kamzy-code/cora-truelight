import { NextResponse } from "next/server";

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED"
  | "OFFLINE"
  | "VOICE_UNAVAILABLE"
  | "VERIFICATION_REQUIRED"
  | "UPSTREAM_FAILED"
  | "UNAVAILABLE";

/** One error shape for the whole API — `code` is stable for clients to branch on, `error` is safe, human-readable copy. */
export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  options: { retryAfterSeconds?: number } = {}
): NextResponse {
  const headers: Record<string, string> = {};
  if (options.retryAfterSeconds) headers["Retry-After"] = String(options.retryAfterSeconds);
  return NextResponse.json(
    { error: message, code, ...(options.retryAfterSeconds ? { retryAfterSeconds: options.retryAfterSeconds } : {}) },
    { status, headers }
  );
}
