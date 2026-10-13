import { intEnv } from "@/src/config/env";

/** How long a visitor's conversation is kept before the retention job deletes it (shown on /privacy and enforced by `npm run purge:threads`). */
export const chatRetentionDays = () => Math.max(1, intEnv("CHAT_RETENTION_DAYS", 30));
