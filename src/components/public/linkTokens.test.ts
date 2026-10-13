import { describe, expect, it } from "vitest";
import { tokenize } from "@/src/components/public/linkTokens";

describe("tokenize", () => {
  it("turns bare URLs into links and keeps trailing punctuation as text", () => {
    expect(tokenize("See https://example.org/wcc. Thanks!")).toEqual([
      { type: "text", text: "See " },
      { type: "link", text: "https://example.org/wcc", href: "https://example.org/wcc" },
      { type: "text", text: ". Thanks!" },
    ]);
  });

  it("handles markdown links, using the label as link text", () => {
    expect(tokenize("Listen [here](https://t.me/chan/3237) now")).toEqual([
      { type: "text", text: "Listen " },
      { type: "link", text: "here", href: "https://t.me/chan/3237" },
      { type: "text", text: " now" },
    ]);
  });

  it("keeps long maps URLs with query strings intact", () => {
    const url = "https://www.google.com/maps/dir/?api=1&destination=Foret+Event+Center%2C+Owerri";
    const tokens = tokenize(`Directions: ${url}`);
    expect(tokens[1]).toMatchObject({ type: "link", href: url });
  });

  it("never links dangerous schemes, and leaves plain text alone", () => {
    expect(tokenize("[click](javascript:alert(1)) and data:text/html,hi")).toEqual([
      { type: "text", text: "[click](javascript:alert(1)) and data:text/html,hi" },
    ]);
    expect(tokenize("no links here")).toEqual([{ type: "text", text: "no links here" }]);
  });
});
