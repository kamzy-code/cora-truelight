/** Proof-of-humanity check (Cloudflare Turnstile in production). Behind an interface so tests and dev don't need the network. */
export interface BotVerifier {
  /** False when no provider is configured — callers then skip the human check entirely. */
  readonly enabled: boolean;
  verify(token: string, ip: string): Promise<boolean>;
}

export class DisabledBotVerifier implements BotVerifier {
  readonly enabled = false;
  async verify(): Promise<boolean> {
    return true;
  }
}
