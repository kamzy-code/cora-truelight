import { coraConfig } from "@/src/config/cora";
import { chatRetentionDays } from "@/src/config/privacy";

export const metadata = { title: `Privacy — ${coraConfig.assistantName}` };
// Retention is read from the environment at request time, so the page always matches what the job actually enforces.
export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  const days = chatRetentionDays();
  const email = process.env.CORA_CONTACT_EMAIL;
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10 text-[15px] leading-relaxed">
      <h1 className="text-2xl font-semibold tracking-tight">Privacy</h1>
      <p className="mt-2 text-muted">How {coraConfig.assistantName}, the {coraConfig.orgName} companion, handles your information.</p>

      <Section title="No account needed">
        You don&apos;t sign up or give your name. {coraConfig.assistantName} recognises your browser with a random anonymous ID in a cookie so it can keep your conversation together.
      </Section>
      <Section title="What we keep">
        The text of your conversation with {coraConfig.assistantName} is stored against that anonymous ID for {days} days, then deleted automatically. You can delete it yourself at any time with the &ldquo;Clear&rdquo; button in the chat — that removes it from our servers.
      </Section>
      <Section title="Voice">
        If you use voice, your recording is sent to our speech provider (ElevenLabs) to be turned into text, and CORA&apos;s reply is turned into speech the same way. We do not store any audio — recordings and replies exist only in memory while they are processed and played.
      </Section>
      <Section title="Who processes your messages">
        Your messages are sent to an AI language model provider to produce answers. Please don&apos;t share sensitive personal details (passwords, bank or ID numbers, medical information) in the chat.
      </Section>
      <Section title="Reporting a problem">
        If you tap &ldquo;Report a problem&rdquo; on an answer, that answer, the question that prompted it, and your anonymous ID are sent to the {coraConfig.orgName} team so they can correct it.
      </Section>
      <Section title="Cookies and protection">
        We use only essential cookies: your anonymous conversation ID, and a short-lived marker that you passed our human check. To prevent abuse we briefly count requests by IP address and browser; this is not used to identify you. We run no advertising or analytics trackers.
      </Section>
      <Section title="Questions">
        {email ? (
          <>
            Contact the team at <a className="text-primary underline" href={`mailto:${email}`}>{email}</a>.
          </>
        ) : (
          <>Please contact the {coraConfig.orgName} team through their official channels.</>
        )}
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="font-medium">{title}</h2>
      <p className="mt-1 text-muted">{children}</p>
    </section>
  );
}
