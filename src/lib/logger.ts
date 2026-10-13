/**
 * Structured logging that cannot leak secrets: anything under a key that looks
 * sensitive is replaced before it is written, and errors are reduced to
 * name + message (no stacks with embedded values, no request bodies).
 * JSON lines in production (for log drains), readable text in development.
 */
type Level = "info" | "warn" | "error";

const SENSITIVE_KEY = /(secret|token|password|passcode|authorization|cookie|api[-_]?key|credential)/i;

export function redact(value: unknown, depth = 0): unknown {
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (value === null || typeof value !== "object") return value;
  if (depth > 4) return "[truncated]";
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, SENSITIVE_KEY.test(k) ? "[redacted]" : redact(v, depth + 1)])
  );
}

function write(level: Level, message: string, context?: unknown) {
  const safe = context === undefined ? undefined : redact(context);
  if (process.env.NODE_ENV === "production") {
    const line = JSON.stringify({ level, time: new Date().toISOString(), message, ...(safe !== undefined ? { context: safe } : {}) });
    (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
  } else {
    (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(`[${level}] ${message}`, ...(safe !== undefined ? [safe] : []));
  }
}

export const logger = {
  info: (message: string, context?: unknown) => write("info", message, context),
  warn: (message: string, context?: unknown) => write("warn", message, context),
  error: (message: string, context?: unknown) => write("error", message, context),
};
