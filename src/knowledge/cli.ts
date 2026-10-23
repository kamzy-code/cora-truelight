/**
 * Syncs the knowledge base from its sources.
 *
 *   npm run knowledge:sync                 # incremental: embeds only what changed
 *   npm run knowledge:sync -- --rebuild    # wipe and re-index everything (needed if the embedding model changes)
 *
 * Sources come from the environment (see sources/factory.ts): knowledge/ (reviewed),
 * data/ (uploaded files) and, when WEBSITE_REPO_PATH is set, the Truelight website repo.
 */
import { closeDb } from "@/src/lib/mongodb";
import { getKnowledge } from "@/src/knowledge/container";
import { buildSources } from "@/src/knowledge/sources/factory";

async function main() {
  const rebuild = process.argv.includes("--rebuild");
  const sources = buildSources();
  console.log(`Syncing ${sources.length} source(s)${rebuild ? " (full rebuild)" : ""}…`);
  const run = await (await getKnowledge().createPipeline((m) => console.log(`  ${m}`))).run(sources, { rebuild });

  const { added, updated, unchanged, removed, failed } = run.counts;
  console.log(`\n${run.status.toUpperCase()}: ${added} added, ${updated} updated, ${unchanged} unchanged, ${removed} removed, ${failed} failed`);
  for (const e of run.errors) console.log(`  ✗ ${e.scope}: ${e.message}`);
  // Set the code and let the loop drain instead of process.exit(): exiting while the ONNX runtime still holds native threads can abort with a mutex error.
  process.exitCode = run.status === "ok" ? 0 : 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
