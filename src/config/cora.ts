/**
 * Deployment-level identity for the public CORA. Plain constants (no secrets)
 * so both server (agent instructions) and client (page copy) can import it.
 * Phase 4.2 grows this into the single place persona/voice/sources are
 * configured per deployment; for now it carries what the public chat needs.
 */
export const coraConfig = {
  assistantName: "CORA",
  orgName: "Truelight Glory House",
  tagline: "Your Truelight Glory House companion",
  welcome:
    "Hi, I'm CORA — the digital companion for Truelight Glory House. Ask me about the church, our events, or anything on your mind.",
  disclaimer: "CORA can make mistakes. Please confirm important details with the Truelight team.",
  /** Official channels shown when the AI is paused or over budget. Verify with the Truelight team before launch. */
  fallbackLinks: [
    { label: "Visit our website", href: "https://www.truelightgloryhouse.com" },
    { label: "Join our Telegram channel", href: "https://t.me/Truelightghofficial" },
  ],
} as const;
