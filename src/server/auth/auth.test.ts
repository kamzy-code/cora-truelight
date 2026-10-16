import { describe, expect, it } from "vitest";
import { SignJWT, generateKeyPair, createLocalJWKSet, exportJWK } from "jose";
import { parseAllowlist, roleForEmail } from "@/src/server/auth/allowlist";
import { can } from "@/src/server/auth/permissions";
import { hashPasscode, verifyPasscode } from "@/src/server/auth/passcode";
import { createSessionToken, readSessionToken } from "@/src/server/auth/session";
import { isValidDisplayToken, issueDisplayToken } from "@/src/server/auth/displayKey";
import { buildAuthUrl, newTransaction, safeNext, verifyIdToken } from "@/src/server/auth/google";

describe("permissions", () => {
  it("keeps settings and team management admin-only", () => {
    expect(can("admin", "settings")).toBe(true);
    expect(can("admin", "team")).toBe(true);
    expect(can("editor", "settings")).toBe(false);
    expect(can("editor", "team")).toBe(false);
  });
  it("gives admins everything and editors only content permissions", () => {
    expect(can("admin", "operator")).toBe(true);
    expect(can("editor", "operator")).toBe(false);
    expect(can("editor", "display")).toBe(false);
    expect(can("editor", "knowledge")).toBe(true);
  });
});

describe("allowlist", () => {
  it("parses email:role pairs, normalises case, defaults to editor, skips junk", () => {
    const map = parseAllowlist("Pastor@X.org:admin, media@x.org , bad, :admin, who@x.org:superuser");
    expect(map.get("pastor@x.org")).toBe("admin");
    expect(map.get("media@x.org")).toBe("editor");
    expect(map.has("bad")).toBe(false);
    expect(map.has("who@x.org")).toBe(false); // unknown role is never widened to something real
  });
  it("is empty (nobody allowed) when unset", () => {
    expect(roleForEmail(undefined, "a@x.org")).toBeNull();
    expect(roleForEmail("a@x.org:admin", " A@X.ORG ")).toBe("admin");
  });
});

describe("passcode", () => {
  it("verifies the right passcode and rejects wrong, empty and malformed hashes", async () => {
    const stored = await hashPasscode("correct horse battery");
    expect(await verifyPasscode("correct horse battery", stored)).toBe(true);
    expect(await verifyPasscode("wrong horse battery!", stored)).toBe(false);
    expect(await verifyPasscode("anything", undefined)).toBe(false);
    expect(await verifyPasscode("anything", "plaintext")).toBe(false);
  });
  it("uses a fresh salt every time and refuses short passcodes", async () => {
    expect(await hashPasscode("same passcode 123")).not.toBe(await hashPasscode("same passcode 123"));
    await expect(hashPasscode("short")).rejects.toThrow();
  });
});

describe("session tokens", () => {
  it("round-trips a session", async () => {
    const token = await createSessionToken({ email: "a@x.org", role: "admin", provider: "passcode" });
    expect(await readSessionToken(token)).toEqual({ email: "a@x.org", role: "admin", provider: "passcode" });
  });
  it("round-trips the team member id (uid) and the team provider, and omits uid when absent", async () => {
    const withUid = await createSessionToken({ email: "grace", role: "editor", provider: "team", uid: "member-1" });
    expect(await readSessionToken(withUid)).toEqual({ email: "grace", role: "editor", provider: "team", uid: "member-1" });
    const without = await readSessionToken(await createSessionToken({ email: "a@x.org", role: "admin", provider: "google" }));
    expect(without && "uid" in without).toBe(false);
  });
  it("rejects tampered, foreign and missing tokens without throwing", async () => {
    const token = await createSessionToken({ email: "a@x.org", role: "editor", provider: "google" });
    expect(await readSessionToken(token.slice(0, -3) + "abc")).toBeNull();
    expect(await readSessionToken("not.a.jwt")).toBeNull();
    expect(await readSessionToken(undefined)).toBeNull();
    const foreign = await new SignJWT({ role: "admin", provider: "google" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("evil@x.org")
      .setIssuer("cora")
      .setAudience("cora-admin")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("a-different-secret"));
    expect(await readSessionToken(foreign)).toBeNull();
  });
  it("rejects a token with an unknown role even if correctly signed for another audience", async () => {
    const wrongAudience = await new SignJWT({ role: "admin", provider: "google" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("a@x.org")
      .setIssuer("cora")
      .setAudience("someone-else")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("cora-dev-only-session-secret"));
    expect(await readSessionToken(wrongAudience)).toBeNull();
  });
});

describe("display token", () => {
  it("is valid until it expires and rejects forgeries", () => {
    const now = 1_000_000;
    const token = issueDisplayToken(now, 30);
    expect(isValidDisplayToken(token, now + 1)).toBe(true);
    expect(isValidDisplayToken(token, now + 31 * 86_400_000)).toBe(false);
    expect(isValidDisplayToken(token.replace(/.$/, "x"), now)).toBe(false);
    expect(isValidDisplayToken(undefined, now)).toBe(false);
  });
});

describe("google helpers", () => {
  it("builds an auth URL with PKCE S256, state and nonce", () => {
    const tx = newTransaction("/admin");
    const url = new URL(buildAuthUrl({ clientId: "cid", redirectUri: "https://app/cb" }, tx));
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBe(tx.state);
    expect(url.searchParams.get("nonce")).toBe(tx.nonce);
    expect(url.searchParams.get("code_challenge")).not.toBe(tx.verifier); // challenge is a hash, never the verifier
    expect(url.searchParams.get("client_id")).toBe("cid");
  });

  it("only allows same-site admin destinations after login", () => {
    expect(safeNext("/operator")).toBe("/operator");
    expect(safeNext("/admin/knowledge")).toBe("/admin/knowledge");
    expect(safeNext("https://evil.com")).toBe("/admin");
    expect(safeNext("//evil.com")).toBe("/admin");
    expect(safeNext("/admin/../../etc")).toBe("/admin");
    expect(safeNext(null)).toBe("/admin");
  });

  describe("verifyIdToken", () => {
    async function setup() {
      const { publicKey, privateKey } = await generateKeyPair("RS256");
      const jwk = { ...(await exportJWK(publicKey)), alg: "RS256", kid: "k1" };
      const getKey = createLocalJWKSet({ keys: [jwk] });
      const sign = (claims: Record<string, unknown>, overrides: { aud?: string; iss?: string } = {}) =>
        new SignJWT(claims)
          .setProtectedHeader({ alg: "RS256", kid: "k1" })
          .setIssuer(overrides.iss ?? "https://accounts.google.com")
          .setAudience(overrides.aud ?? "cid")
          .setExpirationTime("5m")
          .sign(privateKey);
      return { getKey, sign };
    }
    const expected = { clientId: "cid", nonce: "n1" };

    it("returns the lower-cased verified email for a valid token", async () => {
      const { getKey, sign } = await setup();
      const token = await sign({ email: "Pastor@X.org", email_verified: true, nonce: "n1" });
      expect(await verifyIdToken(token, expected, getKey)).toBe("pastor@x.org");
    });
    it("rejects wrong nonce, wrong audience, wrong issuer, unverified email", async () => {
      const { getKey, sign } = await setup();
      await expect(verifyIdToken(await sign({ email: "a@x.org", email_verified: true, nonce: "OTHER" }), expected, getKey)).rejects.toThrow();
      await expect(verifyIdToken(await sign({ email: "a@x.org", email_verified: true, nonce: "n1" }, { aud: "x" }), expected, getKey)).rejects.toThrow();
      await expect(verifyIdToken(await sign({ email: "a@x.org", email_verified: true, nonce: "n1" }, { iss: "https://evil" }), expected, getKey)).rejects.toThrow();
      await expect(verifyIdToken(await sign({ email: "a@x.org", email_verified: false, nonce: "n1" }), expected, getKey)).rejects.toThrow();
    });
    it("rejects a token signed by a different key", async () => {
      const { getKey } = await setup();
      const other = await generateKeyPair("RS256");
      const forged = await new SignJWT({ email: "a@x.org", email_verified: true, nonce: "n1" })
        .setProtectedHeader({ alg: "RS256", kid: "k1" })
        .setIssuer("https://accounts.google.com")
        .setAudience("cid")
        .setExpirationTime("5m")
        .sign(other.privateKey);
      await expect(verifyIdToken(forged, expected, getKey)).rejects.toThrow();
    });
  });
});
