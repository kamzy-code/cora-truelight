import { NextResponse } from "next/server";
import { authorize } from "@/src/server/auth/authorize";
import { readdir, stat } from "node:fs/promises";
import { join, relative, extname, sep } from "node:path";

const AUDIO_ROOT = join(process.cwd(), "public", "audio");
const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".ogg", ".m4a", ".flac", ".aac"]);

interface AudioFileEntry {
  name: string;
  url: string;
  sizeBytes: number;
}

interface AudioFolder {
  name: string;
  files: AudioFileEntry[];
}

async function collectFiles(dir: string, acc: Map<string, AudioFileEntry[]>): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectFiles(fullPath, acc);
      continue;
    }
    if (!AUDIO_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue;

    const relDir = relative(AUDIO_ROOT, dir).split(sep).join("/") || "(root)";
    const relFile = relative(AUDIO_ROOT, fullPath).split(sep).join("/");
    const info = await stat(fullPath);
    const list = acc.get(relDir) ?? [];
    list.push({ name: entry.name, url: `/audio/${relFile}`, sizeBytes: info.size });
    acc.set(relDir, list);
  }
}

/**
 * Server-side listing of public/audio/** — the picker only ever chooses
 * files already dropped there (no upload; browsers can't reveal a real
 * filesystem path anyway), grouped by folder so the operator can "select
 * all in this folder" when building a conversation.
 */
export async function GET(request: Request) {
  const auth = await authorize(request, "operator");
  if (!auth.ok) return auth.response;

  const acc = new Map<string, AudioFileEntry[]>();
  try {
    await collectFiles(AUDIO_ROOT, acc);
  } catch (error) {
    console.error("GET /api/audio-files: failed to read public/audio:", error);
    return NextResponse.json({ folders: [] });
  }

  const folders: AudioFolder[] = Array.from(acc.entries())
    .map(([name, files]) => ({ name, files: files.sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json({ folders });
}
