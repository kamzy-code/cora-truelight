import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { DocumentSource, SourceDocument } from "@/src/knowledge/types";
import { parseFrontMatter } from "@/src/knowledge/sources/frontMatter";

/**
 * Staff-reviewed markdown kept in the repo (`knowledge/`). These are the
 * authoritative statements — event facts, official wording — and are marked
 * `reviewed`, so when they disagree with text merely extracted from the
 * website, retrieval prefers them. Edited by pull request, so every change to
 * what CORA treats as truth has an author and a history.
 */
export class KnowledgeFolderSource implements DocumentSource {
  readonly id = "reviewed";
  readonly label = "Reviewed knowledge (knowledge/ folder)";

  constructor(private readonly dir: string) {}

  async read(): Promise<SourceDocument[]> {
    const files = await this.markdownFiles(this.dir);
    const docs: SourceDocument[] = [];
    for (const file of files) {
      const { data, body } = parseFrontMatter(await readFile(file, "utf-8"));
      const text = body.trim();
      if (!text) continue;
      const rel = relative(this.dir, file).split(sep).join("/");
      docs.push({
        id: `reviewed:${rel}`,
        sourceId: this.id,
        kind: "reviewed",
        priority: data.priority === "standard" ? "standard" : "reviewed",
        title: data.title ?? rel.replace(/\.md$/, ""),
        text,
        url: data.url || undefined,
      });
    }
    return docs;
  }

  private async markdownFiles(dir: string): Promise<string[]> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return []; // no knowledge/ folder yet is fine — nothing reviewed to add
    }
    const out: string[] = [];
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...(await this.markdownFiles(full)));
      else if (entry.name.toLowerCase().endsWith(".md") && entry.name.toLowerCase() !== "readme.md") out.push(full);
    }
    return out.sort();
  }
}
