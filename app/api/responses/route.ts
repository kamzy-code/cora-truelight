import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { randomUUID } from "node:crypto";
import { getDb } from "@/src/lib/mongodb";
import { databaseUnavailableResponse, isDuplicateKeyError, conflictResponse } from "@/src/lib/apiErrors";
import { createResponsesSchema } from "@/src/lib/schemas";
import type { CoraResponse } from "@/src/types";

/** Bulk create — always an array, even for one item, so "select all in folder" (Task 5's file picker) can create every part of a new conversation in a single request. */
export async function POST(request: Request) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createResponsesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request body" }, { status: 400 });
  }

  const docs: CoraResponse[] = parsed.data.items.map((item) => ({
    id: randomUUID(),
    title: item.title,
    category: item.category ?? "general",
    type: "prerecorded",
    text: item.text ?? "",
    audioUrl: item.audioUrl,
    confirmBeforePlay: item.confirmBeforePlay ?? false,
    instant: item.instant ?? false,
    conversationId: item.conversationId ?? null,
    order: item.order ?? null,
    isQuickResponse: item.isQuickResponse ?? false,
  }));

  try {
    const db = await getDb();
    // insertMany mutates each doc it's given, injecting `_id` — insert copies
    // so the array we return to the client stays free of it, matching
    // GET /api/library's deliberate `projection: { _id: 0 }` stripping.
    await db.collection<CoraResponse>("responses").insertMany(docs.map((doc) => ({ ...doc })));
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return conflictResponse("POST /api/responses", error);
    }
    return databaseUnavailableResponse("POST /api/responses", error);
  }

  return NextResponse.json(docs, { status: 201 });
}
