import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guards against a deploy-only failure: code that runs for every web request must not STATICALLY import packages that
 * need browser/native APIs or are only for sync jobs. `pdf-parse` (via pdfjs) needs DOMMatrix/canvas and crashes at load
 * time on a serverless host without them — it took down the whole site on its first deploy, while working on a laptop.
 * Dynamic `import()` is fine (evaluated only when called) and is deliberately not followed.
 */
const BANNED = ["pdf-parse", "pdfjs-dist", "@napi-rs/canvas", "mammoth", "typescript", "@mastra/fastembed", "onnxruntime-node"];
const ROOT = process.cwd();

function listRouteFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) listRouteFiles(full, out);
    else if (/^(route\.ts|page\.tsx|layout\.tsx)$/.test(name)) out.push(full);
  }
  return out;
}

function resolveLocal(spec: string, from: string): string | null {
  const base = spec.startsWith("@/") ? join(ROOT, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  return [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((p) => existsSync(p) && statSync(p).isFile()) ?? null;
}

// `import x from "y"` / `import "y"` / `export … from "y"` — but not `import type` / `export type` (erased at build).
const STATIC = /^\s*(?:(?:import|export)\s+(?!type\b)[^;]*?\bfrom\s*|import\s*)["']([^"']+)["']/gm;

function reachablePackages(entries: string[]): { packages: Map<string, string>; files: number } {
  const seen = new Set<string>();
  const packages = new Map<string, string>(); // package -> first file that imports it
  const stack = [...entries];
  while (stack.length) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(file, "utf-8");
    for (const match of source.matchAll(STATIC)) {
      const spec = match[1];
      const local = resolveLocal(spec, file);
      if (local) stack.push(local);
      else if (!spec.startsWith(".") && !spec.startsWith("@/") && !spec.startsWith("node:")) {
        const pkg = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
        if (!packages.has(pkg)) packages.set(pkg, file.replace(`${ROOT}/`, ""));
      }
    }
  }
  return { packages, files: seen.size };
}

describe("web request path imports", () => {
  const entries = [...listRouteFiles(join(ROOT, "app")), join(ROOT, "proxy.ts")];
  const { packages, files } = reachablePackages(entries);

  it("actually walks the graph (sanity check, so a broken walker can't pass silently)", () => {
    expect(entries.length).toBeGreaterThan(30);
    expect(files).toBeGreaterThan(100);
    for (const expected of ["mongodb", "zod", "jose", "@mastra/core"]) expect(packages.has(expected)).toBe(true);
  });

  it("never statically imports browser-dependent or sync-job-only packages", () => {
    const violations = BANNED.filter((pkg) => packages.has(pkg)).map((pkg) => `${pkg}  (imported by ${packages.get(pkg)})`);
    expect(violations).toEqual([]);
  });
});
