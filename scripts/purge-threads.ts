/**
 * Deletes visitor conversations idle for longer than CHAT_RETENTION_DAYS (default 30).
 *
 *   npm run purge:threads              # delete
 *   npm run purge:threads -- --dry-run # report only
 *
 * Schedule it daily (the GitHub workflow in .github/workflows does this).
 */
import { chatRetentionDays } from "@/src/config/privacy";
import { closeDb } from "@/src/lib/mongodb";
import { liveAiMemory } from "@/src/mastra/memory";
import { purgeStaleThreads } from "@/src/server/retention/purgeThreads";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const days = chatRetentionDays();
  const result = await purgeStaleThreads(liveAiMemory, { olderThanDays: days, dryRun });
  console.log(`${dryRun ? "[dry run] would delete" : "Deleted"} ${result.deleted.length} of ${result.considered} visitor conversation(s) idle > ${days} days.`);
  if (result.failed.length) console.log(`  ${result.failed.length} failed: ${result.failed.join(", ")}`);
  process.exitCode = result.failed.length ? 1 : 0;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
