"use client";

import { useCallback, useEffect, useState } from "react";

export interface PublicConfig {
  /** False until the first response arrives — the UI holds the composer until then to avoid flicker. */
  ready: boolean;
  tier: "full" | "text_only" | "offline";
  voiceEnabled: boolean;
  verification: { required: boolean; verified: boolean; siteKey: string | null };
  contactEmail: string | null;
}

const INITIAL: PublicConfig = {
  ready: false,
  tier: "full",
  voiceEnabled: false,
  verification: { required: false, verified: true, siteKey: null },
  contactEmail: null,
};

/** Server-decided capabilities (service tier, voice, human check). Re-fetchable after the server says things changed. */
export function usePublicConfig() {
  const [config, setConfig] = useState<PublicConfig>(INITIAL);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/config");
      if (!res.ok) throw new Error(`config ${res.status}`);
      const body = await res.json();
      setConfig({
        ready: true,
        tier: body.tier,
        voiceEnabled: Boolean(body.voiceEnabled),
        verification: body.verification,
        contactEmail: body.contactEmail ?? null,
      });
    } catch {
      setConfig((current) => ({ ...current, ready: true })); // an unreachable/limited config call shouldn't brick the chat — the server still enforces every rule on each request
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load of external server state on mount
    void refresh();
  }, [refresh]);

  return { config, refresh };
}
