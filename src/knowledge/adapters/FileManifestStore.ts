import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { EMPTY_MANIFEST, type Manifest, type ManifestStore } from "@/src/knowledge/types";

/** JSON file manifest for local/VPS use. Written atomically (temp file + rename) so a crash can't leave it half-written. */
export class FileManifestStore implements ManifestStore {
  constructor(private readonly path: string) {}

  async read(): Promise<Manifest> {
    try {
      return JSON.parse(await readFile(this.path, "utf-8")) as Manifest;
    } catch {
      return { ...EMPTY_MANIFEST, entries: {} };
    }
  }

  async write(manifest: Manifest): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    await writeFile(tmp, JSON.stringify(manifest, null, 2));
    await rename(tmp, this.path);
  }
}
