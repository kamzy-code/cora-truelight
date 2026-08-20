// One-time (but safely re-runnable) migration of the bundled
// src/data/responses.json into MongoDB. Preserves each entry's exact `id`
// string so CoraConfig.DEFAULT_SHORTCUTS keeps working unchanged, sets
// conversationId/order to null (all 8 are standalone, not conversation
// parts), and marks isQuickResponse: true on all of them so the Quick
// Responses grid shows exactly what it does today post-cutover — no
// behavior regression. Plain Node + the native driver, no framework,
// mirrors the style of scripts/generate-tone-wav.mjs.

import { createRequire } from "node:module";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";

const require = createRequire(import.meta.url);
const root = dirname(dirname(fileURLToPath(import.meta.url)));

async function loadEnvLocal() {
  try {
    const raw = await readFile(join(root, ".env.local"), "utf-8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim();
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    // .env.local not found — rely on whatever's already in the environment
  }
}

async function main() {
  await loadEnvLocal();

  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB;
  if (!uri || !dbName) {
    console.error("MONGODB_URI / MONGODB_DB not set — copy .env.example to .env.local first.");
    process.exit(1);
  }

  const responses = require("../src/data/responses.json");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db(dbName);
  const responsesCollection = db.collection("responses");
  const conversationsCollection = db.collection("conversations");

  await responsesCollection.createIndex({ id: 1 }, { unique: true });
  await responsesCollection.createIndex({ conversationId: 1 });
  await conversationsCollection.createIndex({ id: 1 }, { unique: true });
  console.log("Indexes ensured.");

  for (const response of responses) {
    const doc = {
      ...response,
      conversationId: null,
      order: null,
      isQuickResponse: true,
    };
    await responsesCollection.updateOne({ id: doc.id }, { $set: doc }, { upsert: true });
    console.log(`  upserted ${doc.id}`);
  }

  const allResponses = await responsesCollection.find({}, { projection: { _id: 0 } }).toArray();
  const allConversations = await conversationsCollection.find({}, { projection: { _id: 0 } }).toArray();

  const cacheDir = join(root, "cache");
  await mkdir(cacheDir, { recursive: true });
  await writeFile(
    join(cacheDir, "library-snapshot.json"),
    JSON.stringify({ responses: allResponses, conversations: allConversations }, null, 2)
  );

  console.log(
    `\nMigrated ${responses.length} responses into MongoDB (db: "${dbName}"). ` +
      `Snapshot written to cache/library-snapshot.json.`
  );

  await client.close();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
