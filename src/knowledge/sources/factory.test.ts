import { describe, expect, it } from "vitest";
import { buildSources } from "@/src/knowledge/sources/factory";

const ids = (sources: { id: string }[]) => sources.map((s) => s.id);

describe("buildSources", () => {
  it("includes the reviewed folder, uploaded files and (when configured) the website", () => {
    expect(ids(buildSources({ WEBSITE_REPO_PATH: "/site" }, "/app", () => true))).toEqual(["reviewed", "files", "website"]);
  });

  it("leaves a missing folder OUT of the run, so its existing documents are preserved rather than deleted", () => {
    // e.g. the GitHub runner: knowledge/ is checked out, the gitignored data/ is not
    expect(ids(buildSources({}, "/app", (p) => p === "/app/knowledge"))).toEqual(["reviewed"]);
    expect(ids(buildSources({}, "/app", () => false))).toEqual([]);
  });

  it("honours KNOWLEDGE_DIR and DATA_DIR overrides, and only adds the website when a checkout path is set", () => {
    const seen: string[] = [];
    const sources = buildSources({ KNOWLEDGE_DIR: "/k", DATA_DIR: "/d" }, "/app", (p) => (seen.push(p), true));
    expect(seen).toEqual(["/k", "/d"]);
    expect(ids(sources)).not.toContain("website");
  });
});
