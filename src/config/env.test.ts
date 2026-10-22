import { afterEach, describe, expect, it } from "vitest";
import { floatEnv, intEnv } from "@/src/config/env";

afterEach(() => {
  delete process.env.T_VALUE;
});

describe("floatEnv", () => {
  it("uses the fallback when unset, blank, whitespace, malformed, zero or negative — a blank variable must never mean 0", () => {
    for (const raw of [undefined, "", "   ", "abc", "0", "-1"]) {
      if (raw === undefined) delete process.env.T_VALUE;
      else process.env.T_VALUE = raw;
      expect(floatEnv("T_VALUE", 0.62)).toBe(0.62);
    }
  });
  it("parses a valid positive decimal", () => {
    process.env.T_VALUE = "0.31";
    expect(floatEnv("T_VALUE", 0.62)).toBe(0.31);
  });
});

describe("intEnv", () => {
  it("falls back on blank or malformed values", () => {
    process.env.T_VALUE = "";
    expect(intEnv("T_VALUE", 7)).toBe(7);
    process.env.T_VALUE = "x";
    expect(intEnv("T_VALUE", 7)).toBe(7);
    process.env.T_VALUE = "12";
    expect(intEnv("T_VALUE", 7)).toBe(12);
  });
});
