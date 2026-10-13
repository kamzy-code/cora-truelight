export interface FrontMatter {
  data: Record<string, string>;
  body: string;
}

/** Minimal `---\nkey: value\n---` header parser — enough for title/url/priority, no YAML dependency. */
export function parseFrontMatter(raw: string): FrontMatter {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { data: {}, body: raw };
  const data: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx > 0) data[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
  }
  return { data, body: match[2] };
}
