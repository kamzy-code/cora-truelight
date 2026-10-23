import { readdir, readFile } from "node:fs/promises";
import { basename, extname, join, relative, sep } from "node:path";
import type { DocumentSource, SourceDocument } from "@/src/knowledge/types";

const SUPPORTED = new Set([".pdf", ".docx", ".md", ".txt"]);

/** Uploaded/dropped files (`data/`): PDF, DOCX, Markdown, text — e.g. event programmes and speaker packs. Kept out of git. */
export class LocalFilesSource implements DocumentSource {
  readonly id = "files";
  readonly label = "Uploaded documents (data/ folder)";

  constructor(private readonly dir: string) {}

  async read(): Promise<SourceDocument[]> {
    const docs: SourceDocument[] = [];
    for (const file of await this.collect(this.dir)) {
      const text = (await extractText(file)).trim();
      if (!text) continue;
      const rel = relative(this.dir, file).split(sep).join("/");
      docs.push({
        id: `file:${rel}`,
        sourceId: this.id,
        kind: "document",
        priority: "standard",
        title: basename(file, extname(file)).replace(/[_-]+/g, " "),
        text,
      });
    }
    return docs;
  }

  private async collect(dir: string): Promise<string[]> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    const out: string[] = [];
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...(await this.collect(full)));
      else if (entry.name.toLowerCase() !== "readme.md" && SUPPORTED.has(extname(entry.name).toLowerCase())) out.push(full);
    }
    return out.sort();
  }
}

/**
 * The PDF and Word parsers are imported HERE, on demand, never at the top of the file: `pdf-parse` needs browser graphics
 * APIs (DOMMatrix, canvas) and crashes at load time on a serverless host that lacks them. Only a sync job reads such files,
 * so the web request path must never evaluate these modules (see importGraph.test.ts).
 */
async function extractText(file: string): Promise<string> {
  const ext = extname(file).toLowerCase();
  if (ext === ".pdf") {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: await readFile(file) });
    try {
      return (await parser.getText()).text;
    } finally {
      await parser.destroy();
    }
  }
  if (ext === ".docx") {
    const mammoth = (await import("mammoth")).default;
    return (await mammoth.extractRawText({ buffer: await readFile(file) })).value;
  }
  return readFile(file, "utf-8");
}
