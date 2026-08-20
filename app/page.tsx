import Link from "next/link";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-background text-text">
      <div className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight">CORA</h1>
        <p className="mt-2 font-mono text-xs tracking-[0.3em] text-muted uppercase">
          UPSCALE 2026 Runtime
        </p>
      </div>
      <div className="flex gap-4">
        <Link
          href="/display"
          className="rounded-full border border-white/10 px-6 py-2.5 text-sm text-text transition-colors hover:border-primary/60"
        >
          Open Display
        </Link>
        <Link
          href="/operator"
          className="rounded-full border border-white/10 px-6 py-2.5 text-sm text-text transition-colors hover:border-primary/60"
        >
          Open Operator
        </Link>
      </div>
    </div>
  );
}
