import { describe, expect, it } from "vitest";
import { mac, signValue, verifyValue } from "@/src/server/security/signedValue";

describe("signedValue", () => {
  const secret = "s3cret";

  it("round-trips a payload, including payloads that contain dots", () => {
    const signed = signValue("visitor", "a.b-c", secret);
    expect(verifyValue("visitor", signed, secret)).toBe("a.b-c");
  });

  it("rejects a tampered payload or signature", () => {
    const signed = signValue("visitor", "abc", secret);
    expect(verifyValue("visitor", signed.replace("abc", "abd"), secret)).toBeNull();
    expect(verifyValue("visitor", signed.slice(0, -2) + "xx", secret)).toBeNull();
  });

  it("rejects a value signed with another secret", () => {
    expect(verifyValue("visitor", signValue("visitor", "abc", "other"), secret)).toBeNull();
  });

  it("separates purposes: a value for one use cannot be replayed as another", () => {
    expect(verifyValue("human", signValue("visitor", "abc", secret), secret)).toBeNull();
    expect(mac("a", "x", secret)).not.toBe(mac("b", "x", secret));
  });

  it("rejects missing or malformed input", () => {
    expect(verifyValue("visitor", undefined, secret)).toBeNull();
    expect(verifyValue("visitor", "no-dot", secret)).toBeNull();
    expect(verifyValue("visitor", ".sig", secret)).toBeNull();
  });
});
