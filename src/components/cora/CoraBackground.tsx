/**
 * Single ambient background layer: aurora gradients + fine grid + vignette.
 * Pure CSS — no video, no per-frame JS, kept to one composed effect per design.md §50.
 */
export function CoraBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-background">
      <div
        className="absolute inset-[-20%] opacity-60 blur-3xl"
        style={{
          background:
            "radial-gradient(closest-side, rgba(var(--color-primary-rgb), 0.35), transparent 70%)",
          animation: "cora-aurora-drift-a 22s ease-in-out infinite",
        }}
      />
      <div
        className="absolute inset-[-20%] opacity-40 blur-3xl"
        style={{
          background:
            "radial-gradient(closest-side, rgba(var(--color-secondary-rgb), 0.28), transparent 70%)",
          animation: "cora-aurora-drift-b 28s ease-in-out infinite",
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--color-text) 1px, transparent 1px), linear-gradient(to bottom, var(--color-text) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 45%, transparent 0%, transparent 35%, var(--color-background) 90%)",
        }}
      />
    </div>
  );
}
