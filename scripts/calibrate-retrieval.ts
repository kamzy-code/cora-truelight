/**
 * Measures how the CURRENT embedder scores questions the knowledge base should
 * and should not be able to answer, and suggests KB_MIN_SCORE. Scores are
 * specific to the embedding model, so re-run this whenever it changes:
 *
 *   npm run knowledge:calibrate
 */
import { getKnowledge } from "@/src/knowledge/container";
import { closeDb } from "@/src/lib/mongodb";

const SHOULD_ANSWER = [
  "When is WCC 2026?",
  "Where is the venue for the World Changers Convention?",
  "What time are the WCC sessions each day?",
  "Who is the lead pastor of Truelight Glory House?",
  "Where is the church located?",
  "What events happen every Tuesday?",
  "How can I contact the church?",
  "Is there a sermon about Jubilee?",
  "What is the church's mission and vision?",
  "How do I give an offering?",
];
const SHOULD_NOT = [
  "What is the capital of France?",
  "How do I bake bread?",
  "Who won the football world cup in 2022?",
  "Explain quantum computing",
  "What's the best programming language?",
];

async function best(question: string): Promise<number> {
  const { embedder, index } = getKnowledge();
  const hits = await index.search((await embedder.embed([question]))[0], 1);
  return hits[0]?.score ?? 0;
}

async function main() {
  const { embedder } = getKnowledge();
  console.log(`embedder: ${embedder.id}\n`);
  const inScores = await Promise.all(SHOULD_ANSWER.map(best));
  const outScores = await Promise.all(SHOULD_NOT.map(best));
  SHOULD_ANSWER.forEach((q, i) => console.log(`  answerable   ${inScores[i].toFixed(3)}  ${q}`));
  SHOULD_NOT.forEach((q, i) => console.log(`  unanswerable ${outScores[i].toFixed(3)}  ${q}`));

  const lowestIn = Math.min(...inScores);
  const highestOut = Math.max(...outScores);
  console.log(`\nlowest answerable: ${lowestIn.toFixed(3)}   highest unanswerable: ${highestOut.toFixed(3)}`);
  if (lowestIn > highestOut) {
    console.log(`Clean gap. Suggested KB_MIN_SCORE=${((lowestIn + highestOut) / 2).toFixed(2)}`);
  } else {
    console.log("WARNING: the ranges overlap — no single threshold separates them. Review the knowledge base content or the embedding model.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
