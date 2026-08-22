/**
 * Reads every .pdf/.docx/.md(/.txt) file under data/, chunks it, embeds the
 * chunks locally via fastembed, and upserts them into the knowledge_base
 * vector index. Safe to re-run any time data/ changes — chunk ids are
 * deterministic (`${relativePath}#${chunkIndex}`), so re-ingesting updates
 * existing vectors instead of duplicating them.
 *
 *   npx tsx src/mastra/ingest.ts
 */
import { readdir, readFile } from "node:fs/promises";
import { join, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { embedMany } from "ai";
import { fastembed } from "@mastra/fastembed";
import { MDocument } from "@mastra/rag";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import { knowledgeVectorStore, KNOWLEDGE_BASE_INDEX, KNOWLEDGE_BASE_DIMENSION } from "@/src/mastra/vectorStore";

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const DATA_DIR = join(root, "data");
const SUPPORTED_EXTENSIONS = new Set([".pdf", ".docx", ".md", ".txt"]);

async function collectFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(fullPath)));
    } else if (entry.name.toLowerCase() === "readme.md") {
      continue; // folder-convention doc, not event content
    } else if (SUPPORTED_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      files.push(fullPath);
    }
  }
  return files;
}

async function extractText(filePath: string): Promise<string> {
  const ext = extname(filePath).toLowerCase();
  if (ext === ".pdf") {
    const buffer = await readFile(filePath);
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return result.text;
    } finally {
      await parser.destroy();
    }
  }
  if (ext === ".docx") {
    const buffer = await readFile(filePath);
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }
  // .md / .txt
  return readFile(filePath, "utf-8");
}

async function main() {
  const files = await collectFiles(DATA_DIR);
  if (files.length === 0) {
    console.log(`No .pdf/.docx/.md/.txt files found in ${DATA_DIR} — nothing to ingest.`);
    return;
  }

  await knowledgeVectorStore.createIndex({
    indexName: KNOWLEDGE_BASE_INDEX,
    dimension: KNOWLEDGE_BASE_DIMENSION,
  });

  let totalChunks = 0;

  for (const filePath of files) {
    const relPath = relative(DATA_DIR, filePath);
    const text = await extractText(filePath);
    if (!text.trim()) {
      console.log(`  skipped ${relPath} (no extractable text)`);
      continue;
    }

    const doc = MDocument.fromText(text, { source: relPath });
    const chunks = await doc.chunk({ strategy: "recursive", maxSize: 500, overlap: 50 });
    if (chunks.length === 0) continue;

    const { embeddings } = await embedMany({
      model: fastembed,
      values: chunks.map((c) => c.text),
    });

    await knowledgeVectorStore.upsert({
      indexName: KNOWLEDGE_BASE_INDEX,
      vectors: embeddings,
      ids: chunks.map((_, i) => `${relPath}#${i}`),
      metadata: chunks.map((c, i) => ({ text: c.text, source: relPath, chunkIndex: i })),
    });

    console.log(`  ${relPath} -> ${chunks.length} chunk(s)`);
    totalChunks += chunks.length;
  }

  console.log(`\nIngested ${files.length} file(s), ${totalChunks} chunk(s) total, into "${KNOWLEDGE_BASE_INDEX}".`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
