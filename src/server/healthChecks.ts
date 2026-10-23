import { isProduction } from "@/src/config/env";
import { getDb } from "@/src/lib/mongodb";
import { googleConfig, passcodeEnabled } from "@/src/server/auth/providers";
import { getContainer } from "@/src/server/container";
import { getTeam } from "@/src/team/container";
import type { HealthCheck } from "@/src/server/health";

const present = (name: string) => Boolean(process.env[name]);
const missing = (names: string[]) => names.filter((n) => !present(n));

/** Concrete checks for this deployment. Config checks look only at whether a variable is SET — never at its value. */
export async function buildHealthChecks(): Promise<HealthCheck[]> {
  // Imported lazily so the public health route doesn't pull the Mastra graph in until it actually runs.
  const { liveAiMemory } = await import("@/src/mastra/memory");
  const { knowledgeVectorStore } = await import("@/src/mastra/vectorStore");

  return [
    { name: "Database (Mongo)", critical: true, run: async () => ({ ok: Boolean(await (await getDb()).command({ ping: 1 })) }) },
    { name: "Conversation memory", critical: true, run: async () => ({ ok: Array.isArray((await liveAiMemory.listThreads({ perPage: 1 })).threads) }) },
    { name: "Knowledge index", critical: true, run: async () => ({ ok: (await knowledgeVectorStore.listIndexes()).length > 0, detail: "no index — run a knowledge sync" }) },
    {
      name: "AI model key",
      critical: false,
      run: async () => ({ ok: present("OPENROUTER_API_KEY"), detail: "OPENROUTER_API_KEY is not set" }),
    },
    {
      name: "Voice provider",
      critical: false,
      run: async () => {
        const gone = missing(["ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID"]);
        return { ok: gone.length === 0, detail: `missing ${gone.join(", ")}` };
      },
    },
    {
      name: "Signing secrets",
      critical: false,
      run: async () => {
        const gone = missing(["SESSION_SECRET", "VISITOR_COOKIE_SECRET"]);
        return { ok: !isProduction() || gone.length === 0, detail: `missing ${gone.join(", ")} (required in production)` };
      },
    },
    {
      name: "Admin sign-in",
      critical: false,
      run: async () => {
        // Team accounts (stored in the database) count too — they are the normal way to sign in online.
        const team = await getTeam().service.count().catch(() => 0);
        return { ok: googleConfig() !== null || passcodeEnabled() || team > 0, detail: "no way to sign in — create an admin with `npm run admin:create-user`" };
      },
    },
    {
      name: "Shared rate limits",
      critical: false,
      run: async () => ({
        ok: !isProduction() || (present("UPSTASH_REDIS_REST_URL") && present("UPSTASH_REDIS_REST_TOKEN")),
        detail: "using per-instance memory — set UPSTASH_REDIS_REST_* so limits are shared across instances",
      }),
    },
    {
      name: "Bot protection",
      critical: false,
      run: async () => ({ ok: getContainer().botVerifier.enabled || !isProduction(), detail: "Turnstile not configured — public voice stays disabled in production" }),
    },
  ];
}
