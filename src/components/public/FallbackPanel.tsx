import { coraConfig } from "@/src/config/cora";

/** Shown when the AI is paused (maintenance or over budget): never a dead end — always the official ways to reach the team. */
export function FallbackPanel({ contactEmail }: { contactEmail: string | null }) {
  return (
    <div
      className="rounded-2xl p-4 text-[15px]"
      style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
    >
      <p className="font-medium">{coraConfig.assistantName} is taking a short break.</p>
      <p className="mt-1 text-muted">In the meantime, you can reach {coraConfig.orgName} here:</p>
      <ul className="mt-3 flex flex-col gap-2">
        {coraConfig.fallbackLinks.map((link) => (
          <li key={link.href}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline-offset-2 hover:underline"
            >
              {link.label}
            </a>
          </li>
        ))}
        {contactEmail && (
          <li>
            <a href={`mailto:${contactEmail}`} className="text-primary underline-offset-2 hover:underline">
              Email the team
            </a>
          </li>
        )}
      </ul>
    </div>
  );
}
