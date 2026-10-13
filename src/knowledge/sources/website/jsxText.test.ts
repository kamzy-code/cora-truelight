import { describe, expect, it } from "vitest";
import { extractTextFromSource } from "@/src/knowledge/sources/website/jsxText";

const extract = (code: string) => extractTextFromSource(code, "x.jsx").split("\n");

describe("extractTextFromSource", () => {
  it("keeps JSX text and descriptive attributes, drops class names and plumbing", () => {
    const lines = extract(`
      import Foo from "./Foo";
      export default function P() {
        const [open, setOpen] = useState("closed state value");
        return (
          <section className="flex items-center gap-2 text-sm md:px-4">
            <h1>Welcome to Truelight Glory House</h1>
            <img src="/hero.png" alt="Congregation worshipping together" className="w-full rounded-lg" />
            <a href="mailto:info@example.org">Email us</a>
            <button onClick={() => setOpen(true)}>Register now</button>
          </section>
        );
      }`);
    expect(lines).toContain("Welcome to Truelight Glory House");
    expect(lines).toContain("Congregation worshipping together");
    expect(lines).toContain("mailto:info@example.org");
    expect(lines).toContain("Register now");
    expect(lines.join(" ")).not.toMatch(/flex items-center|hero\.png|\.\/Foo/);
  });

  it("emits object literals as one key: value line so a record stays together, skipping image/id keys", () => {
    const lines = extract(`
      const events = [
        { id: 1, title: 'Word Feast', date: 'Every Tuesday', time: '5:00 PM - 7:00 PM', location: 'Church Auditorium',
          image: Img, highlights: ['Teaching', 'Prayer'], registrationOpen: true },
      ];`);
    expect(lines).toEqual([
      "title: Word Feast; date: Every Tuesday; time: 5:00 PM - 7:00 PM; location: Church Auditorium; highlights: Teaching, Prayer",
    ]);
  });

  it("keeps long template-literal prose (bios) from exported data", () => {
    const lines = extract("export const info = { title: 'Lead Pastor', description: `Pastor Ifeanyi Uwakwe is the Global Senior Pastor of Truelight Glory House.` };");
    expect(lines[0]).toContain("title: Lead Pastor");
    expect(lines[0]).toContain("Global Senior Pastor");
  });

  it("keeps non-asset URLs under url/href/link keys but never image or CDN URLs", () => {
    const lines = extract(`const s = [{ name: 'Facebook', url: 'https://facebook.com/truelight', image: 'https://res.cloudinary.com/x/a.png', cover: 'https://res.cloudinary.com/x/b.png' }];`);
    expect(lines[0]).toBe("name: Facebook; url: https://facebook.com/truelight");
  });

  it("drops UI noise such as validation messages and short toggle labels, and dedupes repeats", () => {
    const lines = extract(`
      const f = () => { errors.email = "Please enter a valid email"; };
      const a = <div>{open ? "Close form" : "Register"} <span>Join us</span> <span>Join us</span></div>;`);
    expect(lines.join("|")).not.toMatch(/valid email|Close form/);
    expect(lines.filter((l) => l === "Join us")).toHaveLength(1);
  });

  it("skips inline CSS, form plumbing and error copy", () => {
    const lines = extract(`
      const a = <style>{\`@keyframes spin { 0% { transform: rotate(0deg); } }\`}</style>;
      const b = <style>
        @keyframes float { 0%, 100% { transform: translate(0, 0); } 25% { transform: translate(20px, -20px); } }
      </style>;
      const opts = [{ value: 'yes', label: 'Yes' }];
      const req = { method: 'POST', mode: 'no-cors' };
      const msg = "Registration could not be confirmed. Please try again.";`);
    expect(lines.join("|")).not.toMatch(/keyframes|POST|no-cors|could not/);
  });

  it("returns an empty string for code with no content", () => {
    expect(extractTextFromSource("export const x = 1; function f(){ return a + b; }")).toBe("");
  });
});
