import { NextResponse } from "next/server";

/** A write couldn't reach Mongo — distinct from a 400 (bad input) or 404 (not found), so the operator UI can tell "you typed something wrong" apart from "the database is down". */
export function databaseUnavailableResponse(context: string, error: unknown): NextResponse {
  console.error(`${context}: Mongo unavailable:`, error);
  return NextResponse.json(
    { error: "Database unavailable — existing responses remain playable from cache." },
    { status: 503 }
  );
}

/**
 * True for a Mongo duplicate-key error (code 11000) — covers both a plain
 * insertOne (MongoServerError, code on the error itself) and an insertMany
 * (MongoBulkWriteError, code nested in `writeErrors`). IDs are randomUUID()
 * generated, so this should be practically unreachable; it exists so a freak
 * collision reports as a real conflict instead of being misdiagnosed as "the
 * database is down".
 */
export function isDuplicateKeyError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const err = error as { code?: number; writeErrors?: { code?: number }[] };
  if (err.code === 11000) return true;
  return Array.isArray(err.writeErrors) && err.writeErrors.some((e) => e.code === 11000);
}

export function conflictResponse(context: string, error: unknown): NextResponse {
  console.error(`${context}: duplicate-key conflict:`, error);
  return NextResponse.json(
    { error: "ID collision generating a new record — extremely rare, please retry." },
    { status: 409 }
  );
}
