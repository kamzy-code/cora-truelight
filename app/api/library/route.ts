import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { getDb } from "@/src/lib/mongodb";
import { readLibrarySnapshot, writeLibrarySnapshot, type LibrarySnapshot } from "@/src/lib/librarySnapshot";
import type { CoraResponse, Conversation } from "@/src/types";

/**
 * Combined responses+conversations read — one round trip for both tabs'
 * hydration call. Reads Mongo and refreshes the on-disk snapshot on success;
 * on any Mongo error (down, unreachable, timed out) falls back to that
 * snapshot instead of failing the request, so a DB outage degrades to
 * read-only last-known-good data rather than breaking the app.
 */
export async function GET(request: Request) {
  const auth = await authorize(request, "display");
  if (!auth.ok) return auth.response;

  try {
    const db = await getDb();
    const [responses, conversations] = await Promise.all([
      db.collection<CoraResponse>("responses").find({}, { projection: { _id: 0 } }).toArray(),
      db.collection<Conversation>("conversations").find({}, { projection: { _id: 0 } }).toArray(),
    ]);

    const data: LibrarySnapshot = { responses, conversations };
    writeLibrarySnapshot(data).catch((err) => console.error("Failed to write library snapshot:", err));

    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/library: Mongo unavailable, falling back to snapshot:", error);
    const data = await readLibrarySnapshot();
    return NextResponse.json(data);
  }
}
