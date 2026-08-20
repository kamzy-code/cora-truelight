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
}

let cachedClientPromise: Promise<MongoClient> | undefined;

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

export async function getDb(): Promise<Db> {
  const dbName = process.env.MONGODB_DB;
  if (!dbName) {
    throw new Error("MONGODB_DB is not set — copy .env.example to .env.local and fill it in.");
  }
  const client = await getClientPromise();
  return client.db(dbName);
}
