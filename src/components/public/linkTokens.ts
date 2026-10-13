export type RichToken = { type: "text"; text: string } | { type: "link"; text: string; href: string };

const MARKDOWN_LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
const BARE_URL = /https?:\/\/[^\s<>"')]+/g;
const TRAILING_PUNCTUATION = /[.,!?;:]+$/;

/** Only plain http(s) links are ever rendered as links — never javascript:, data:, etc. */
function safeHref(candidate: string): string | null {
  try {
    const url = new URL(candidate);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Splits an answer into text and links. CORA is told to write plain text, but
 * models sometimes emit markdown links anyway; both `[label](url)` and bare
 * URLs become safe, clickable links (trailing punctuation stays outside).
 */
export function tokenize(text: string): RichToken[] {
  const tokens: RichToken[] = [];
  const push = (t: RichToken) => {
    if (t.type === "text" && !t.text) return;
    tokens.push(t);
  };

  function scanBare(chunk: string) {
    let last = 0;
    for (const match of chunk.matchAll(BARE_URL)) {
      const start = match.index ?? 0;
      const trailing = match[0].match(TRAILING_PUNCTUATION)?.[0] ?? "";
      const raw = match[0].slice(0, match[0].length - trailing.length);
      const href = safeHref(raw);
      if (!href) continue;
      push({ type: "text", text: chunk.slice(last, start) });
      push({ type: "link", text: raw, href });
      last = start + raw.length;
    }
    push({ type: "text", text: chunk.slice(last) });
  }

  let cursor = 0;
  for (const match of text.matchAll(MARKDOWN_LINK)) {
    const start = match.index ?? 0;
    const href = safeHref(match[2]);
    if (!href) continue;
    scanBare(text.slice(cursor, start));
    push({ type: "link", text: match[1], href });
    cursor = start + match[0].length;
  }
  scanBare(text.slice(cursor));
  return tokens;
}
