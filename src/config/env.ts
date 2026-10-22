/** Anything that looks like an environment — lets config functions take a plain object in tests instead of the full ProcessEnv. */
export type EnvLike = Record<string, string | undefined>;

/** Small typed readers for environment configuration — one place that decides how a missing/malformed value behaves. */

export function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/** A positive decimal (e.g. a score threshold). Blank, malformed or non-positive values fall back — a blank variable must never read as 0. */
export function floatEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function boolEnv(name: string, fallback = false): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  return raw.toLowerCase() === "true";
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}
