import { describe, expect, it } from "vitest";
import { redact } from "@/src/lib/logger";

describe("redact", () => {
  it("replaces sensitive keys at any depth, case-insensitively", () => {
    expect(redact({ ok: 1, apiKey: "sk-123", nested: { Authorization: "Bearer x", fine: "y", list: [{ passcode: "p" }] } })).toEqual({
      ok: 1,
      apiKey: "[redacted]",
      nested: { Authorization: "[redacted]", fine: "y", list: [{ passcode: "[redacted]" }] },
    });
  });
  it("reduces errors to name and message only (no stack)", () => {
    expect(redact(new TypeError("boom"))).toEqual({ name: "TypeError", message: "boom" });
  });
  it("passes primitives through and stops at excessive depth", () => {
    expect(redact("text")).toBe("text");
    expect(redact(null)).toBeNull();
    const deep = { a: { b: { c: { d: { e: { f: 1 } } } } } };
    expect(JSON.stringify(redact(deep))).toContain("[truncated]");
  });
});
