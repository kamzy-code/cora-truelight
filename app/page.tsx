import { PublicChat } from "@/src/components/public/PublicChat";

/** The public CORA. The operator console and stage display (/operator, /display) are separate, event-only surfaces. */
export default function Home() {
  return <PublicChat />;
}
