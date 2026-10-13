import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { getDb } from "@/src/lib/mongodb";
import { databaseUnavailableResponse } from "@/src/lib/apiErrors";
import { updateConversationSchema } from "@/src/lib/schemas";
import type { Conversation, CoraResponse } from "@/src/types";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = updateConversationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request body" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const updated = await db.collection<Conversation>("conversations").findOneAndUpdate(
      { id },
      { $set: { ...parsed.data, updatedAt: new Date().toISOString() } },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    if (!updated) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }
    return NextResponse.json(updated);
  } catch (error) {
    return databaseUnavailableResponse("PATCH /api/conversations/[id]", error);
  }
}

/** Cascades: deleting a conversation also deletes every response that points at it as its conversationId — an orphaned part referencing a dead conversation would be worse than losing it. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  const { id } = await params;

  try {
    const db = await getDb();
    const deleted = await db.collection<Conversation>("conversations").deleteOne({ id });
    if (deleted.deletedCount === 0) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }
    const partsDeleted = await db.collection<CoraResponse>("responses").deleteMany({ conversationId: id });
    return NextResponse.json({ deleted: true, partsDeleted: partsDeleted.deletedCount });
  } catch (error) {
    return databaseUnavailableResponse("DELETE /api/conversations/[id]", error);
  }
}
