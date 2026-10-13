import { MongoClient, type Db } from "mongodb";

// Next.js dev mode hot-reloads route handler modules on nearly every
// request, which would otherwise construct a fresh MongoClient (and TCP
// connection pool) each time. Cache the connection promise on `globalThis`
// in development so it survives module reloads — the standard fix for this
// exact class of problem, and the same underlying lesson (a long-lived
// singleton must not be torn down/recreated by a dev-mode reload cycle) as
// every other "don't destroy in cleanup" bug already hit in this app, just
// at the module-reload layer instead of the React-effect layer.
declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
  var _mongoIndexesPromise: Promise<void> | undefined;
}

let cachedClientPromise: Promise<MongoClient> | undefined;
let cachedIndexesPromise: Promise<void> | undefined;

function createClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set — copy .env.example to .env.local and fill it in.");
  }
  // Short server-selection timeout so "Mongo is down" fails fast (a few
  // seconds) instead of hanging on the driver's 30s default — the whole
  // point of the offline-fallback design is that a request degrades to the
  // cached snapshot quickly, not that it stalls the operator's UI.
  return new MongoClient(uri, { serverSelectionTimeoutMS: 3000 }).connect();
}

function getClientPromise(): Promise<MongoClient> {
  if (process.env.NODE_ENV === "development") {
    return (globalThis._mongoClientPromise ??= createClientPromise());
  }
  return (cachedClientPromise ??= createClientPromise());
}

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

function getIndexesPromise(db: Db): Promise<void> {
  if (process.env.NODE_ENV === "development") {
    return (globalThis._mongoIndexesPromise ??= ensureIndexes(db));
  }
  return (cachedIndexesPromise ??= ensureIndexes(db));
}

export async function getDb(): Promise<Db> {
  const dbName = process.env.MONGODB_DB;
  if (!dbName) {
    throw new Error("MONGODB_DB is not set — copy .env.example to .env.local and fill it in.");
  }
  const client = await getClientPromise();
  const db = client.db(dbName);
  await getIndexesPromise(db);
  return db;
}

/** For scripts (CLI, evals): releases the pooled connection so the process can exit on its own instead of hanging on an idle socket. */
export async function closeDb(): Promise<void> {
  const pending = process.env.NODE_ENV === "development" ? globalThis._mongoClientPromise : cachedClientPromise;
  if (!pending) return;
  await (await pending).close().catch(() => {});
  globalThis._mongoClientPromise = undefined;
  cachedClientPromise = undefined;
}
