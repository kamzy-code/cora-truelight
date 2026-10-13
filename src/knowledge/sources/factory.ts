import type { EnvLike } from "@/src/config/env";
import { join } from "node:path";
import type { DocumentSource } from "@/src/knowledge/types";
import { KnowledgeFolderSource } from "@/src/knowledge/sources/KnowledgeFolderSource";
import { LocalFilesSource } from "@/src/knowledge/sources/LocalFilesSource";
import { WebsiteRepoSource } from "@/src/knowledge/sources/website/WebsiteRepoSource";

/** Which sources a deployment ingests, decided by environment — the website source only exists when a checkout path is configured. */
export function buildSources(env: EnvLike = process.env, root = process.cwd()): DocumentSource[] {
  const sources: DocumentSource[] = [
    new KnowledgeFolderSource(env.KNOWLEDGE_DIR ?? join(root, "knowledge")),
    new LocalFilesSource(env.DATA_DIR ?? join(root, "data")),
  ];
  if (env.WEBSITE_REPO_PATH) {
    sources.push(
      new WebsiteRepoSource({ repoPath: env.WEBSITE_REPO_PATH, siteUrl: env.WEBSITE_URL ?? "https://www.truelightgloryhouse.com" })
    );
  }
  return sources;
}
