import type { EnvLike } from "@/src/config/env";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { DocumentSource } from "@/src/knowledge/types";
import { KnowledgeFolderSource } from "@/src/knowledge/sources/KnowledgeFolderSource";
import { LocalFilesSource } from "@/src/knowledge/sources/LocalFilesSource";
import { WebsiteRepoSource } from "@/src/knowledge/sources/website/WebsiteRepoSource";

/**
 * Which sources a deployment ingests, decided by environment and by what actually exists on THIS machine.
 * A content folder that isn't there (e.g. the gitignored `data/` on the GitHub runner) is left OUT of the run
 * rather than read as "empty" — the pipeline only removes documents for sources it read successfully, so an
 * absent source leaves its existing documents alone instead of wiping them. The website source only exists
 * when a checkout path is configured.
 */
export function buildSources(
  env: EnvLike = process.env,
  root = process.cwd(),
  exists: (path: string) => boolean = existsSync
): DocumentSource[] {
  const knowledgeDir = env.KNOWLEDGE_DIR ?? join(root, "knowledge");
  const dataDir = env.DATA_DIR ?? join(root, "data");
  const sources: DocumentSource[] = [];
  if (exists(knowledgeDir)) sources.push(new KnowledgeFolderSource(knowledgeDir));
  if (exists(dataDir)) sources.push(new LocalFilesSource(dataDir));
  if (env.WEBSITE_REPO_PATH) {
    sources.push(
      new WebsiteRepoSource({ repoPath: env.WEBSITE_REPO_PATH, siteUrl: env.WEBSITE_URL ?? "https://www.truelightgloryhouse.com" })
    );
  }
  return sources;
}
