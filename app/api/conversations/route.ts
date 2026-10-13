import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { randomUUID } from "node:crypto";
import { getDb } from "@/src/lib/mongodb";
import { databaseUnavailableResponse, isDuplicateKeyError, conflictResponse } from "@/src/lib/apiErrors";
import { createConversationSchema } from "@/src/lib/schemas";
import type { Conversation } from "@/src/types";

export async function POST(request: Request) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createConversationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request body" }, { status: 400 });
  }

  const now = new Date().toISOString();
  const conversation: Conversation = {
    id: randomUUID(),
    title: parsed.data.title,
    ...(parsed.data.description ? { description: parsed.data.description } : {}),
    category: parsed.data.category,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const db = await getDb();
    // insertOne mutates the doc it's given, injecting `_id` — insert a copy
    // so the object we return to the client stays free of it (app code only
    // ever deals in the `id` string, never Mongo's internal ObjectId).
    await db.collection<Conversation>("conversations").insertOne({ ...conversation });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return conflictResponse("POST /api/conversations", error);
    }
    return databaseUnavailableResponse("POST /api/conversations", error);
  }

  return NextResponse.json(conversation, { status: 201 });
}
