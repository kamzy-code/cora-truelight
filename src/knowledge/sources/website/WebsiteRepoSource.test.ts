import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebsiteRepoSource } from "@/src/knowledge/sources/website/WebsiteRepoSource";
import { parseSermons } from "@/src/knowledge/sources/website/sermons";
import { parseRoutes } from "@/src/knowledge/sources/website/routes";

const SECRET = "SUPER_SECRET_DO_NOT_INDEX";
let repo: string;

async function put(rel: string, content: string) {
  const full = join(repo, rel);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, content);
}

beforeAll(async () => {
  repo = await mkdtemp(join(tmpdir(), "cora-site-"));
  await put(
    "src/App.jsx",
    `import Home from "./pages/Home"; import About from "./pages/About";
     export default () => (<Routes><Route path="/" element={<Home />} /><Route path="/about" element={<About />} /></Routes>);`
  );
  await put(
    "src/pages/Home.jsx",
    `import Footer from "../components/Footer";
     export default () => (<div><h1>Welcome to Truelight Glory House, a vibrant ministry</h1><Footer /></div>);`
  );
  await put(
    "src/pages/About.jsx",
    `import Footer from "../components/Footer"; import { mission } from "../components/data";
     export default () => (<div><h1>About our church, our history and the people who serve here</h1><Footer /></div>);`
  );
  await put("src/components/Footer.jsx", `export default () => <footer>Visit us at Wesley Building, 289 Okigwe Rd, Adjacent Access Bank Orji.</footer>;`);
  await put("src/components/data.js", `export const mission = { title: "Our Mission", content: "To disciple the nations for Christ and advance the kingdom." };`);
  await put("src/components/Orphan.jsx", `export default () => <p>This dead component is never imported by any route page.</p>;`);
  // Things that must NEVER be read:
  await put(".env", `API_KEY=${SECRET}`);
  await put("Code.gs", `const ADMIN_PASSWORD = "${SECRET}";`);
  await put("public/telegram-messages/.session.txt", SECRET);
  await put("telegram-scrapper.js", `const apiHash = "${SECRET}";`);
  await put("src/secrets/leak.jsx", `export default () => <p>${SECRET} placed under an unlisted folder</p>;`);
  await put(
    "public/telegram-messages/audio_messages.json",
    JSON.stringify([{ title: "SUNDAY SERVICE\n\nFOCUS: FAITH\nSPEAKER: PASTOR X", link: "https://t.me/chan/3257" }, { title: "", link: "https://t.me/chan/1" }])
  );
});

afterAll(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("WebsiteRepoSource", () => {
  const read = () => new WebsiteRepoSource({ repoPath: repo, siteUrl: "https://example.org/" }).read();

  it("indexes pages and the components they use, with route-based citation URLs", async () => {
    const docs = await read();
    const byId = Object.fromEntries(docs.map((d) => [d.id, d]));
    expect(byId["website:src/pages/Home.jsx"].url).toBe("https://example.org");
    expect(byId["website:src/pages/About.jsx"].url).toBe("https://example.org/about");
    expect(byId["website:src/pages/About.jsx"].title).toContain("About page (/about)");
    // a component shared by two routes is indexed once, cited under "/" (the first route)
    expect(byId["website:src/components/Footer.jsx"].url).toBe("https://example.org");
    expect(byId["website:src/components/Footer.jsx"].title).toContain("/, /about");
    expect(byId["website:src/components/Footer.jsx"].text).toContain("Wesley Building");
    expect(byId["website:src/components/data.js"].text).toContain("disciple the nations");
  });

  it("skips components that no route reaches", async () => {
    expect((await read()).some((d) => d.id.includes("Orphan"))).toBe(false);
  });

  it("never reads or indexes anything outside the allow-list (env, scripts, session files, unlisted folders)", async () => {
    const all = JSON.stringify(await read());
    expect(all).not.toContain(SECRET);
  });

  it("adds one document per sermon with its link as the citation, ignoring empty entries", async () => {
    const sermons = (await read()).filter((d) => d.kind === "sermon");
    expect(sermons).toHaveLength(1);
    expect(sermons[0]).toMatchObject({ id: "sermon:3257", url: "https://t.me/chan/3257" });
    expect(sermons[0].text).toContain("FOCUS: FAITH");
    expect(sermons[0].text).toContain("Listen: https://t.me/chan/3257");
  });

  it("fails loudly (so the pipeline preserves existing data) when the repo or router is missing", async () => {
    await expect(new WebsiteRepoSource({ repoPath: join(repo, "nope"), siteUrl: "https://x" }).read()).rejects.toThrow(/Router file not found/);
  });
});

describe("route + sermon parsing", () => {
  it("maps Route paths to the imports of their element components", () => {
    expect(
      parseRoutes(`import A from "./pages/A"; const r = <Route path="/a" element={<A />} />; const q = <Route path="/q" element={<Missing />} />;`)
    ).toEqual([{ route: "/a", specifier: "./pages/A" }]);
  });
  it("tolerates non-array/invalid sermon input", () => {
    expect(parseSermons({ not: "an array" }, "s")).toEqual([]);
    expect(parseSermons([{ title: 5, link: "x" }, null], "s")).toEqual([]);
  });
});
