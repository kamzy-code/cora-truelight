import { NextResponse } from "next/server";
import { getKnowledgeStatus } from "@/src/knowledge/status";
import { authorize } from "@/src/server/auth/authorize";

export async function GET(request: Request) {
  const auth = await authorize(request, "knowledge");
  if (!auth.ok) return auth.response;
  return NextResponse.json(await getKnowledgeStatus());
}
