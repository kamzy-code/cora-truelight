export interface CheckResult {
  ok: boolean;
  /** Safe to show an admin: names what is wrong, never a secret value. */
  detail?: string;
}

export interface HealthCheck {
  name: string;
  /** Critical checks decide the public up/down status; non-critical ones only appear in the admin view. */
  critical: boolean;
  run(): Promise<CheckResult>;
}

export interface HealthReport {
  ok: boolean;
  checks: { name: string; critical: boolean; ok: boolean; detail?: string }[];
}

/** Runs every check with a timeout and isolation: one hung or throwing dependency cannot hang or crash the report. */
/** 8s per check: a first (cold) connection to a cloud database from a distant region can take several seconds; uptime monitors allow far longer. */
export async function runHealthChecks(checks: HealthCheck[], timeoutMs = 8000): Promise<HealthReport> {
  const results = await Promise.all(
    checks.map(async (check) => {
      let result: CheckResult;
      try {
        result = await Promise.race([
          check.run(),
          new Promise<CheckResult>((resolve) => setTimeout(() => resolve({ ok: false, detail: "timed out" }), timeoutMs)),
        ]);
      } catch (error) {
        result = { ok: false, detail: error instanceof Error ? error.message.slice(0, 160) : "failed" };
      }
      return { name: check.name, critical: check.critical, ...result };
    })
  );
  return { ok: results.filter((r) => r.critical).every((r) => r.ok), checks: results };
}
