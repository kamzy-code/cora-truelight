import type { BotVerifier } from "@/src/server/security/bot/BotVerifier";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export class TurnstileVerifier implements BotVerifier {
  readonly enabled = true;

  constructor(
    private readonly secretKey: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  /** Fails closed: a network error or timeout counts as "not verified" rather than letting traffic through. */
  async verify(token: string, ip: string): Promise<boolean> {
    try {
      const body = new URLSearchParams({ secret: this.secretKey, response: token });
      if (ip !== "unknown") body.set("remoteip", ip);
      const res = await this.fetchImpl(SITEVERIFY_URL, {
        method: "POST",
        body,
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) return false;
      return ((await res.json()) as { success?: boolean }).success === true;
    } catch {
      return false;
    }
  }
}
