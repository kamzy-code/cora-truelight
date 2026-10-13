import { describe, expect, it } from "vitest";
import { runHealthChecks, type HealthCheck } from "@/src/server/health";

const check = (name: string, critical: boolean, run: HealthCheck["run"]): HealthCheck => ({ name, critical, run });

describe("runHealthChecks", () => {
  it("is ok when all critical checks pass, even if a non-critical one fails", async () => {
    const report = await runHealthChecks([
      check("db", true, async () => ({ ok: true })),
      check("voice", false, async () => ({ ok: false, detail: "missing key" })),
    ]);
    expect(report.ok).toBe(true);
    expect(report.checks[1]).toMatchObject({ name: "voice", ok: false, detail: "missing key" });
  });

  it("is degraded when a critical check fails, throws, or hangs — without crashing or hanging the report", async () => {
    const report = await runHealthChecks(
      [
        check("down", true, async () => ({ ok: false })),
        check("throws", true, async () => { throw new Error("connection refused"); }),
        check("hangs", true, () => new Promise(() => {})),
      ],
      50
    );
    expect(report.ok).toBe(false);
    expect(report.checks.map((c) => c.detail)).toEqual([undefined, "connection refused", "timed out"]);
  });
});
