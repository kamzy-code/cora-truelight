import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { getDb } from "@/src/lib/mongodb";
import { databaseUnavailableResponse } from "@/src/lib/apiErrors";
import { updateResponseSchema } from "@/src/lib/schemas";
import type { CoraResponse } from "@/src/types";

/** Also what the "Add to Quick Response" toggle calls, with body `{ isQuickResponse: boolean }`. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = updateResponseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request body" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const updated = await db.collection<CoraResponse>("responses").findOneAndUpdate(
      { id },
      { $set: parsed.data },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    if (!updated) {
      return NextResponse.json({ error: "Response not found" }, { status: 404 });
    }
    return NextResponse.json(updated);
  } catch (error) {
    return databaseUnavailableResponse("PATCH /api/responses/[id]", error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  const { id } = await params;

  try {
    const db = await getDb();
    const deleted = await db.collection<CoraResponse>("responses").deleteOne({ id });
    if (deleted.deletedCount === 0) {
      return NextResponse.json({ error: "Response not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return databaseUnavailableResponse("DELETE /api/responses/[id]", error);
  }
}
