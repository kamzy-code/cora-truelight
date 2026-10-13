import type { SourceDocument } from "@/src/knowledge/types";

interface RawSermon {
  title?: unknown;
  link?: unknown;
}

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * The website's `audio_messages.json` is a scrape of the Telegram channel:
 * each entry's "title" is the whole post (service, date, focus, speaker) and
 * "link" is the t.me post URL. One document per sermon keeps each retrievable
 * on its own, with the link as its citation.
 */
export function parseSermons(json: unknown, sourceId: string): SourceDocument[] {
  if (!Array.isArray(json)) return [];
  const docs: SourceDocument[] = [];
  for (const raw of json as RawSermon[]) {
    if (typeof raw?.title !== "string" || typeof raw.link !== "string") continue;
    const text = collapse(raw.title);
    const id = raw.link.match(/\/(\d+)\/?$/)?.[1];
    if (!text || !id) continue;
    docs.push({
      id: `sermon:${id}`,
      sourceId,
      kind: "sermon",
      priority: "standard",
      title: `Sermon recording: ${text.slice(0, 80)}`,
      text: `${text}\nListen: ${raw.link}`,
      url: raw.link,
    });
  }
  return docs;
}
