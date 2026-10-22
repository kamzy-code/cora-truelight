/**
 * One-off: copies the local sync status (.cora/prod-manifest.json) into the Mongo manifest, so the first
 * Mongo-backed sync (the nightly GitHub job) sees what's already indexed instead of re-embedding everything.
 *
 *   npx tsx --env-file=.env.production.local scripts/migrate-manifest.ts [path-to-manifest.json]
 */
import { FileManifestStore } from "@/src/knowledge/adapters/FileManifestStore";
import { MongoManifestStore } from "@/src/knowledge/adapters/MongoManifestStore";
import { closeDb, getDb } from "@/src/lib/mongodb";

async function main() {
  const path = process.argv[2] ?? "./.cora/prod-manifest.json";
  const manifest = await new FileManifestStore(path).read();
  const count = Object.keys(manifest.entries).length;
  if (count === 0) throw new Error(`No entries found in ${path} — nothing to migrate.`);
  await new MongoManifestStore(getDb).write(manifest);
  const back = await new MongoManifestStore(getDb).read();
  console.log(`Copied ${count} document entries (last run: ${manifest.lastRun?.status ?? "none"}); Mongo now holds ${Object.keys(back.entries).length}.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
