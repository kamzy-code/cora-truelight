/**
 * Temporary manual verification script for the bare agent (sub-step 1) —
 * no ingestion/tools/Mastra instance yet. Once the full Mastra instance
 * exists (sub-step 4), `mastra dev`'s playground supersedes this.
 *
 *   npx tsx --env-file=.env.local src/mastra/test-agent.ts "your question here"
 */
import { coraLiveAgent, LIVE_AI_RESOURCE, LIVE_AI_THREAD } from "@/src/mastra/agent";

async function main() {
  const question = process.argv[2] ?? "Hi CORA, who are you?";
  console.log(`> ${question}\n`);

  const stream = await coraLiveAgent.stream(question, {
    memory: { thread: LIVE_AI_THREAD, resource: LIVE_AI_RESOURCE },
  });

  for await (const chunk of stream.textStream) {
    process.stdout.write(chunk);
  }
  console.log("\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
