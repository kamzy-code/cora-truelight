import { tokenize } from "@/src/components/public/linkTokens";

/** Renders an answer with safe, clickable links (opened in a new tab, no referrer or opener leaked). */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {tokenize(text).map((token, i) =>
        token.type === "link" ? (
          <a
            key={i}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="break-words text-primary underline underline-offset-2"
          >
            {token.text}
          </a>
        ) : (
          <span key={i}>{token.text}</span>
        )
      )}
    </>
  );
}
