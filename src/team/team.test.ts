import { describe, expect, it, vi } from "vitest";
import { MemoryAuditLog } from "@/src/server/audit/AuditLog";
import { CachingMemberReader } from "@/src/team/CachingMemberReader";
import { MemoryTeamStore } from "@/src/team/MemoryTeamStore";
import { isTeamError, TeamError, TeamService } from "@/src/team/TeamService";
import type { Actor } from "@/src/team/types";

const ROOT: Actor = { label: "root", id: null };
let counter = 0;

function make() {
  const store = new MemoryTeamStore();
  const audit = new MemoryAuditLog();
  const onChange = vi.fn();
  let tick = 0;
  const service = new TeamService(store, audit, onChange, {
    now: () => new Date(Date.UTC(2026, 10, 11, 10, 0, tick++)),
    generatePasscode: () => `generated-passcode-${++counter}`,
  });
  return { service, store, audit, onChange };
}

async function admin(service: TeamService, username: string) {
  return (await service.create({ name: username, username, role: "admin" }, ROOT)).member;
}

describe("creating members", () => {
  it("generates a passcode, returns it once, stores only a hash, and never exposes the hash", async () => {
    const { service, store } = make();
    const { member, passcode } = await service.create({ name: "Grace", username: "Grace", role: "editor" }, ROOT);
    expect(passcode).toMatch(/^generated-passcode-/);
    expect(member).toMatchObject({ username: "grace", role: "editor", active: true, hasPasscode: true });
    expect(JSON.stringify(member)).not.toContain("scrypt");
    expect(JSON.stringify(member)).not.toContain(passcode!);
    const stored = (await store.list())[0];
    expect(stored.passcodeHash).toMatch(/^scrypt:/);
    expect(stored.passcodeHash).not.toContain(passcode!);
  });

  it("lets an email-only (Google) member exist without a passcode", async () => {
    const { service } = make();
    const { member, passcode } = await service.create({ name: "Joy", email: "Joy@Example.org", role: "editor" }, ROOT);
    expect(passcode).toBeNull();
    expect(member).toMatchObject({ email: "joy@example.org", hasPasscode: false, username: null });
    expect((await service.resolveByEmail(" JOY@example.org "))?.name).toBe("Joy");
  });

  it("requires a name, a valid role, and at least one way to sign in", async () => {
    const { service } = make();
    await expect(service.create({ name: " ", username: "abc", role: "editor" }, ROOT)).rejects.toThrow(/name/i);
    await expect(service.create({ name: "X", role: "editor" }, ROOT)).rejects.toThrow(/at least one way/i);
    await expect(service.create({ name: "X", username: "abc", role: "owner" as never }, ROOT)).rejects.toThrow(/role/i);
  });

  it("validates username and email formats", async () => {
    const { service } = make();
    for (const bad of ["ab", "has space", "UPPER!", "-lead", "x".repeat(41)]) {
      await expect(service.create({ name: "X", username: bad, role: "editor" }, ROOT)).rejects.toThrow(/Usernames/);
    }
    await expect(service.create({ name: "X", email: "not-an-email", role: "editor" }, ROOT)).rejects.toThrow(/email/i);
  });

  it("rejects duplicate usernames and emails, case-insensitively", async () => {
    const { service } = make();
    await service.create({ name: "A", username: "grace", email: "g@x.org", role: "editor" }, ROOT);
    await expect(service.create({ name: "B", username: "GRACE", role: "editor" }, ROOT)).rejects.toMatchObject({ kind: "conflict" });
    await expect(service.create({ name: "B", email: "G@X.ORG", role: "editor" }, ROOT)).rejects.toMatchObject({ kind: "conflict" });
  });
});

describe("signing in with a passcode", () => {
  it("accepts the right username (any case) and passcode, and records the sign-in time", async () => {
    const { service } = make();
    const { passcode } = await service.create({ name: "Grace", username: "grace", role: "editor" }, ROOT);
    const member = await service.authenticate("  GRACE ", passcode!);
    expect(member).toMatchObject({ username: "grace", role: "editor" });
    expect(member?.lastLoginAt).not.toBeNull();
  });

  it("refuses a wrong passcode, an unknown user, and an inactive member — all with the same null", async () => {
    const { service } = make();
    const grace = await service.create({ name: "Grace", username: "grace", role: "editor" }, ROOT);
    await admin(service, "boss");
    expect(await service.authenticate("grace", "wrong-passcode-123")).toBeNull();
    expect(await service.authenticate("nobody", "anything-at-all-123")).toBeNull();
    await service.update(grace.member.id, { active: false }, ROOT);
    expect(await service.authenticate("grace", grace.passcode!)).toBeNull();
  });

  it("never lets a Google-only member sign in with a passcode", async () => {
    const { service } = make();
    await service.create({ name: "Joy", email: "joy@x.org", role: "editor" }, ROOT);
    expect(await service.authenticate("joy", "whatever-passcode-1")).toBeNull();
  });

  it("does not resolve inactive members by email", async () => {
    const { service } = make();
    await admin(service, "boss");
    const { member } = await service.create({ name: "Joy", email: "joy@x.org", role: "editor" }, ROOT);
    await service.update(member.id, { active: false }, ROOT);
    expect(await service.resolveByEmail("joy@x.org")).toBeNull();
  });
});

describe("changing members — and not locking the organisation out", () => {
  it("changes role and deactivates/reactivates, auditing each change", async () => {
    const { service, audit } = make();
    await admin(service, "boss");
    const { member } = await service.create({ name: "Grace", username: "grace", role: "editor" }, ROOT);
    expect((await service.update(member.id, { role: "admin" }, ROOT)).role).toBe("admin");
    expect((await service.update(member.id, { active: false }, ROOT)).active).toBe(false);
    expect((await service.update(member.id, { active: true }, ROOT)).active).toBe(true);
    expect(audit.entries.map((e) => e.action)).toContain("team.update");
    expect(audit.entries.find((e) => e.action === "team.update")?.summary).toContain("Grace");
  });

  it("does nothing when nothing changed", async () => {
    const { service, audit } = make();
    const { member } = await service.create({ name: "Grace", username: "grace", role: "editor" }, ROOT);
    const before = audit.entries.length;
    await service.update(member.id, { name: "Grace", role: "editor", active: true }, ROOT);
    expect(audit.entries.length).toBe(before);
  });

  it("stops you demoting or deactivating yourself", async () => {
    const { service } = make();
    const a = await admin(service, "aaa");
    await admin(service, "bbb");
    const me: Actor = { label: "aaa", id: a.id };
    await expect(service.update(a.id, { role: "editor" }, me)).rejects.toMatchObject({ kind: "forbidden" });
    await expect(service.update(a.id, { active: false }, me)).rejects.toMatchObject({ kind: "forbidden" });
    await expect(service.update(a.id, { name: "Renamed" }, me)).resolves.toMatchObject({ name: "Renamed" }); // other edits are fine
  });

  it("never removes the last active admin, but allows it once another exists", async () => {
    const { service } = make();
    const a = await admin(service, "aaa");
    await expect(service.update(a.id, { active: false }, ROOT)).rejects.toThrow(/at least one active admin/i);
    await expect(service.update(a.id, { role: "editor" }, ROOT)).rejects.toThrow(/at least one active admin/i);
    const b = await admin(service, "bbb");
    await expect(service.update(a.id, { role: "editor" }, ROOT)).resolves.toMatchObject({ role: "editor" });
    await expect(service.update(b.id, { active: false }, ROOT)).rejects.toThrow(/at least one active admin/i); // b is now the last
  });

  it("changes emails safely: unique, and never leaves someone with no way in", async () => {
    const { service } = make();
    const { member } = await service.create({ name: "Joy", email: "joy@x.org", role: "editor" }, ROOT);
    await service.create({ name: "Sam", username: "sam", email: "sam@x.org", role: "editor" }, ROOT);
    await expect(service.update(member.id, { email: "sam@x.org" }, ROOT)).rejects.toMatchObject({ kind: "conflict" });
    await expect(service.update(member.id, { email: null }, ROOT)).rejects.toThrow(/no way to sign in/i); // email-only member
    const sam = (await service.list()).find((m) => m.username === "sam")!;
    await expect(service.update(sam.id, { email: null }, ROOT)).resolves.toMatchObject({ email: null }); // has a username, so OK
  });

  it("reports not_found for unknown ids", async () => {
    await expect(make().service.update("nope", { name: "X" }, ROOT)).rejects.toMatchObject({ kind: "not_found" });
  });
});

describe("passcodes", () => {
  it("reset gives a fresh passcode once and kills the old one immediately", async () => {
    const { service } = make();
    const { member, passcode: old } = await service.create({ name: "Grace", username: "grace", role: "editor" }, ROOT);
    const reset = await service.resetPasscode(member.id, ROOT);
    expect(reset.passcode).not.toBe(old);
    expect(await service.authenticate("grace", old!)).toBeNull();
    expect(await service.authenticate("grace", reset.passcode)).not.toBeNull();
  });

  it("can't reset a passcode for a Google-only member", async () => {
    const { service } = make();
    const { member } = await service.create({ name: "Joy", email: "joy@x.org", role: "editor" }, ROOT);
    await expect(service.resetPasscode(member.id, ROOT)).rejects.toThrow(/no passcode/i);
  });

  it("lets a member choose their own passcode, proving they know the current one", async () => {
    const { service } = make();
    const { member, passcode } = await service.create({ name: "Grace", username: "grace", role: "editor" }, ROOT);
    await expect(service.changeOwnPasscode(member.id, "wrong-current-pass", "a brand new passcode 1")).rejects.toMatchObject({ kind: "forbidden" });
    await expect(service.changeOwnPasscode(member.id, passcode!, passcode!)).rejects.toThrow(/different/);
    await expect(service.changeOwnPasscode(member.id, passcode!, "short")).rejects.toMatchObject({ kind: "invalid" });
    await service.changeOwnPasscode(member.id, passcode!, "a brand new passcode 1");
    expect(await service.authenticate("grace", passcode!)).toBeNull();
    expect(await service.authenticate("grace", "a brand new passcode 1")).not.toBeNull();
  });

  it("refuses a passcode change for an inactive member", async () => {
    const { service } = make();
    await admin(service, "boss");
    const { member, passcode } = await service.create({ name: "Grace", username: "grace", role: "editor" }, ROOT);
    await service.update(member.id, { active: false }, ROOT);
    await expect(service.changeOwnPasscode(member.id, passcode!, "a brand new passcode 1")).rejects.toMatchObject({ kind: "forbidden" });
  });

  it("keeps passcodes and hashes out of the audit trail", async () => {
    const { service, audit } = make();
    const { member, passcode } = await service.create({ name: "Grace", username: "grace", role: "editor" }, ROOT);
    const reset = await service.resetPasscode(member.id, ROOT);
    const log = JSON.stringify(audit.entries);
    expect(log).not.toContain(passcode!);
    expect(log).not.toContain(reset.passcode);
    expect(log).not.toContain("scrypt");
  });

  it("recognises its errors by name", () => {
    expect(isTeamError(new TeamError("x", "invalid"))).toBe(true);
    expect(isTeamError(new Error("x"))).toBe(false);
  });
});

describe("CachingMemberReader", () => {
  it("returns the member's CURRENT role, null once deactivated, and refreshes on invalidate", async () => {
    const { service, store } = make();
    await admin(service, "boss");
    const { member } = await service.create({ name: "Grace", username: "grace", role: "editor" }, ROOT);
    const reader = new CachingMemberReader(store, 60_000, () => 0);
    expect(await reader.getActive(member.id)).toEqual({ role: "editor" });
    await store.save({ ...(await store.get(member.id))!, role: "admin" });
    expect(await reader.getActive(member.id)).toEqual({ role: "editor" }); // cached
    reader.invalidate(member.id);
    expect(await reader.getActive(member.id)).toEqual({ role: "admin" });
    await store.save({ ...(await store.get(member.id))!, active: false });
    reader.invalidate(member.id);
    expect(await reader.getActive(member.id)).toBeNull();
    expect(await reader.getActive("never-existed")).toBeNull();
  });

  it("serves the last known answer on a database error, and rethrows if it never had one", async () => {
    let t = 0;
    const get = vi.fn().mockResolvedValueOnce({ active: true, role: "editor" }).mockRejectedValue(new Error("db down"));
    const reader = new CachingMemberReader({ get }, 10, () => t);
    expect(await reader.getActive("m1")).toEqual({ role: "editor" });
    t = 100;
    expect(await reader.getActive("m1")).toEqual({ role: "editor" });
    await expect(reader.getActive("never-cached")).rejects.toThrow("db down");
  });
});
