import { readFile } from "node:fs/promises";
import { basename, extname, join, posix, resolve, sep } from "node:path";
import type { DocumentSource, SourceDocument } from "@/src/knowledge/types";
import { extractTextFromSource } from "@/src/knowledge/sources/website/jsxText";
import { parseRoutes, relativeImports } from "@/src/knowledge/sources/website/routes";
import { parseSermons } from "@/src/knowledge/sources/website/sermons";

export interface WebsiteRepoOptions {
  /** Local checkout of the website repository. */
  repoPath: string;
  /** Public origin, used to turn routes into citation links. */
  siteUrl: string;
}

const ROUTER_FILE = "src/App.jsx";
/** The ONLY places content is read from. Everything else in the repo (env files, scripts, Apps Script, session files) is never opened. */
const CONTENT_ROOTS = ["src/pages", "src/components"];
const SERMONS_FILE = "public/telegram-messages/audio_messages.json";
const CODE_EXTENSIONS = [".jsx", ".js", ".tsx", ".ts"];
const MIN_TEXT_LENGTH = 40;

const humanize = (file: string) =>
  basename(file, extname(file)).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").trim();

/**
 * Reads the Truelight website straight from its source repo, because the live
 * site is a client-rendered app whose HTML is an empty shell. Only files
 * reachable from a route are indexed (dead/commented-out components are not),
 * each is mapped to the route(s) it appears on for citation, and the sermon
 * archive is added as one document per recording.
 */
export class WebsiteRepoSource implements DocumentSource {
  readonly id = "website";
  readonly label = "Truelight website (code repository)";
  private readonly repo: string;

  constructor(private readonly options: WebsiteRepoOptions) {
    this.repo = resolve(options.repoPath);
  }

  async read(): Promise<SourceDocument[]> {
    const routerCode = await this.readAllowed(ROUTER_FILE);
    if (routerCode === null) throw new Error(`Router file not found: ${join(this.repo, ROUTER_FILE)}`);

    const routeFiles = await this.fileRoutes(routerCode);
    const docs: SourceDocument[] = [];
    for (const [file, routes] of routeFiles) {
      const code = await this.readAllowed(file);
      if (code === null) continue;
      const text = extractTextFromSource(code, file);
      if (text.length < MIN_TEXT_LENGTH) continue;
      const sorted = [...routes].sort((a, b) => (a === "/" ? -1 : b === "/" ? 1 : a.localeCompare(b)));
      const isPage = file.startsWith("src/pages/");
      docs.push({
        id: `website:${file}`,
        sourceId: this.id,
        kind: "page",
        priority: "standard",
        title: `Truelight website — ${humanize(file)} ${isPage ? "page" : "section"} (${sorted.join(", ")})`,
        text,
        url: this.urlFor(sorted[0]),
      });
    }

    const sermons = await this.readAllowed(SERMONS_FILE);
    if (sermons !== null) {
      try {
        docs.push(...parseSermons(JSON.parse(sermons), this.id));
      } catch {
        throw new Error(`${SERMONS_FILE} is not valid JSON`);
      }
    }
    return docs;
  }

  /** file (repo-relative, posix) -> the routes it contributes to, via the import graph from each route's page. */
  private async fileRoutes(routerCode: string): Promise<Map<string, Set<string>>> {
    const result = new Map<string, Set<string>>();
    for (const { route, specifier } of parseRoutes(routerCode)) {
      const start = await this.resolveImport(ROUTER_FILE, specifier);
      if (!start) continue;
      const stack = [start];
      const visited = new Set<string>();
      while (stack.length) {
        const file = stack.pop()!;
        if (visited.has(file)) continue;
        visited.add(file);
        (result.get(file) ?? result.set(file, new Set()).get(file)!).add(route);
        const code = await this.readAllowed(file);
        if (code === null) continue;
        for (const spec of relativeImports(code, file)) {
          const next = await this.resolveImport(file, spec);
          if (next) stack.push(next);
        }
      }
    }
    return result;
  }

  /** Resolves `./Foo` from an importing file to an existing, allow-listed code file — or null. */
  private async resolveImport(fromFile: string, specifier: string): Promise<string | null> {
    const base = posix.normalize(posix.join(posix.dirname(fromFile), specifier));
    const candidates = extname(base) ? [base] : [...CODE_EXTENSIONS.map((e) => base + e), ...CODE_EXTENSIONS.map((e) => `${base}/index${e}`)];
    for (const candidate of candidates) {
      if (CODE_EXTENSIONS.includes(extname(candidate)) && (await this.readAllowed(candidate)) !== null) return candidate;
    }
    return null;
  }

  /**
   * The single choke point for reading the repo. A path is readable only if it
   * is the router, the sermon archive, or a code file under a content root —
   * and, after resolution, still inside the repo (no `..` escapes).
   */
  private async readAllowed(relPath: string): Promise<string | null> {
    const normalized = posix.normalize(relPath);
    const allowed =
      normalized === ROUTER_FILE ||
      normalized === SERMONS_FILE ||
      (CONTENT_ROOTS.some((root) => normalized.startsWith(`${root}/`)) && CODE_EXTENSIONS.includes(extname(normalized)));
    if (!allowed || normalized.startsWith("..")) return null;
    const absolute = resolve(this.repo, normalized);
    if (!absolute.startsWith(this.repo + sep)) return null;
    try {
      return await readFile(absolute, "utf-8");
    } catch {
      return null;
    }
  }

  private urlFor(route: string): string {
    const origin = this.options.siteUrl.replace(/\/$/, "");
    return route === "/" ? origin : `${origin}${route}`;
  }
}
