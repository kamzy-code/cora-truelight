import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { CoraResponse, Conversation } from "@/src/types";

export interface LibrarySnapshot {
  responses: CoraResponse[];
  conversations: Conversation[];
}

const CACHE_DIR = join(process.cwd(), "cache");
const SNAPSHOT_PATH = join(CACHE_DIR, "library-snapshot.json");

/** Server-side offline-fallback file: rewritten on every successful Mongo read, read instead of Mongo when it's unreachable. Gitignored — this is runtime state, not source. */
export async function writeLibrarySnapshot(data: LibrarySnapshot): Promise<void> {
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(SNAPSHOT_PATH, JSON.stringify(data, null, 2), "utf-8");
}

export async function readLibrarySnapshot(): Promise<LibrarySnapshot> {
  try {
    const raw = await readFile(SNAPSHOT_PATH, "utf-8");
    return JSON.parse(raw) as LibrarySnapshot;
  } catch {
    return { responses: [], conversations: [] };
  }
}
