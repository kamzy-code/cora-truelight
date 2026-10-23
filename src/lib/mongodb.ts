import { MongoClient, type Db } from "mongodb";
import { intEnv } from "@/src/config/env";
import { memoizeUnlessRejected, type PromiseSlot } from "@/src/lib/memoizeAsync";

// Next.js dev mode hot-reloads route handler modules on nearly every
// request, which would otherwise construct a fresh MongoClient (and TCP
// connection pool) each time. Cache the connection promise on `globalThis`
// in development so it survives module reloads — the standard fix for this
// exact class of problem, and the same underlying lesson (a long-lived
// singleton must not be torn down/recreated by a dev-mode reload cycle) as
// every other "don't destroy in cleanup" bug already hit in this app, just
// at the module-reload layer instead of the React-effect layer.
declare global {
  var _mongoClientSlot: PromiseSlot<MongoClient> | undefined;
  var _mongoIndexesSlot: PromiseSlot<void> | undefined;
}

// In dev the slots live on globalThis so a module reload doesn't open a new connection pool; in production a module
// level object is enough. Both forget a FAILED attempt (see memoizeUnlessRejected) so a blip can't poison the instance.
const dev = process.env.NODE_ENV === "development";
const clientSlot: PromiseSlot<MongoClient> = dev ? (globalThis._mongoClientSlot ??= {}) : {};
const indexesSlot: PromiseSlot<void> = dev ? (globalThis._mongoIndexesSlot ??= {}) : {};

function createClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set — copy .env.example to .env.local and fill it in.");
  }
  // Fail fast against the LOCAL database: the offline-fallback design wants "Mongo is down" to surface in seconds, not
  // stall the operator's UI on the driver's 30s default. A REMOTE cloud database (mongodb+srv, e.g. Atlas) needs longer
  // to open its first encrypted connection — especially from a cold serverless start or a distant region — so it gets
  // more time. Either can be set explicitly with MONGODB_TIMEOUT_MS.
  const timeoutMs = intEnv("MONGODB_TIMEOUT_MS", uri.startsWith("mongodb+srv://") ? 10_000 : 3_000);
  return new MongoClient(uri, { serverSelectionTimeoutMS: timeoutMs }).connect();
}

const getClientPromise = memoizeUnlessRejected(createClientPromise, clientSlot);

// Guarantees the unique-id indexes exist on any database this app talks to,
// including a completely fresh one — createIndex is idempotent, so a no-op
// once already in place. Runs once per process (cached the same way as the
// client promise above) rather than on every getDb() call.
async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("responses").createIndex({ id: 1 }, { unique: true }),
    db.collection("responses").createIndex({ conversationId: 1 }),
    db.collection("conversations").createIndex({ id: 1 }, { unique: true }),
  ]);
}

export async function getDb(): Promise<Db> {
  const dbName = process.env.MONGODB_DB;
  if (!dbName) {
    throw new Error("MONGODB_DB is not set — copy .env.example to .env.local and fill it in.");
  }
  const client = await getClientPromise();
  const db = client.db(dbName);
  await memoizeUnlessRejected(() => ensureIndexes(db), indexesSlot)();
  return db;
}

/** For scripts (CLI, evals): releases the pooled connection so the process can exit on its own instead of hanging on an idle socket. */
export async function closeDb(): Promise<void> {
  const pending = clientSlot.promise;
  clientSlot.promise = undefined;
  indexesSlot.promise = undefined;
  if (!pending) return;
  try {
    await (await pending).close();
  } catch {
    // The connection never opened (or is already closed) — nothing to release.
  }
}
