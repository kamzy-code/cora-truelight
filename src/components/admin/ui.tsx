import type { ReactNode } from "react";

export const BUTTON =
  "rounded-full border border-white/10 px-4 py-2 text-sm hover:border-primary/60 disabled:cursor-not-allowed disabled:opacity-40";
export const INPUT =
  "w-full rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-sm placeholder:text-muted focus:border-primary/60 focus:outline-none";

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {children && <p className="mt-1 text-sm text-muted">{children}</p>}
    </div>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 p-5">
      {title && <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-muted">{title}</h2>}
      {children}
    </section>
  );
}

const TONES = {
  good: { color: "#4ade80", background: "rgba(74,222,128,0.12)" },
  warn: { color: "#fbbf24", background: "rgba(251,191,36,0.12)" },
  bad: { color: "var(--color-error)", background: "rgba(var(--color-error-rgb),0.12)" },
  neutral: { color: "var(--color-muted)", background: "rgba(255,255,255,0.06)" },
} as const;

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className="rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wide" style={TONES[tone]}>
      {children}
    </span>
  );
}

export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(iso));
}
