import ts from "typescript";

/**
 * Pulls the human-readable content out of a React source file by walking its
 * syntax tree — JSX text, descriptive attributes, and the string data in
 * arrays/objects (events lists, bios) — while ignoring everything that is
 * code or styling: class names, imports, URLs to images, state defaults,
 * comparison literals. Object literals are emitted as one `key: value; …`
 * line so a record (an event's title, date and time) stays together.
 */

const PROSE_ATTRIBUTES = new Set([
  "alt", "title", "placeholder", "aria-label", "label", "content", "description", "text", "subtitle", "heading",
]);
const LINK_ATTRIBUTES = new Set(["href"]);
/** Object keys whose values are presentation/plumbing, never content. */
const SKIPPED_KEYS = new Set([
  "image", "img", "src", "icon", "classname", "class", "id", "key", "path", "action", "color", "bg", "gradient",
  "to", "variant", "style", "ref", "role", "target", "rel", "loading", "alt_text",
  // form/network plumbing and duplicates of another key
  "value", "method", "mode", "formtype", "registrationkind", "copyable", "headers", "name_attr",
]);
const URL_KEYS = new Set(["url", "href", "link"]);
const ASSET_URL = /(\.(png|jpe?g|svg|webp|gif|ico|mp4|webm|woff2?|css|js)(\?|$))|cloudinary|unsplash|gstatic|googleapis\.com\/css|\/assets\//i;
const UI_NOISE =
  /^(please\b|invalid\b|error\b|failed\b|loading\b|submitting\b|sending\b|submit\b)|\b(try again|could not|couldn't|failed to)\b/i;
/** Inline <style> blocks and similar: text that is really CSS/JS. */
const CODE_LIKE = /@(keyframes|media|import)\b|[{};]\s*[a-z-]+\s*:|\{[^}]*\}\s*\{/i;
const TAILWIND_TOKEN = /^[a-z0-9:_\-[\]/.%#!()]+$/;

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function hasLetters(text: string): boolean {
  return /\p{L}/u.test(text);
}

/** True for a string that reads like a sentence/phrase rather than code, a class list, or a path. */
function looksLikeProse(text: string, minWords: number): boolean {
  const s = collapse(text);
  if (s.length < 3 || !hasLetters(s) || UI_NOISE.test(s) || CODE_LIKE.test(s)) return false;
  if (/^(https?:|\/|\.|#|data:)/i.test(s) || /^[\w.-]+@[\w.-]+$/.test(s)) return false;
  const tokens = s.split(" ");
  if (tokens.every((t) => TAILWIND_TOKEN.test(t)) && tokens.some((t) => /[-:[\]/]/.test(t)) && !/[.,!?]/.test(s)) {
    return false; // a Tailwind class list
  }
  return tokens.length >= minWords || s.length >= 30;
}

function stringValue(node: ts.Node): string | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return null;
}

function propertyName(prop: ts.ObjectLiteralElementLike): string | null {
  if (!ts.isPropertyAssignment(prop)) return null;
  const n = prop.name;
  return ts.isIdentifier(n) || ts.isStringLiteral(n) ? n.text : null;
}

export function extractTextFromSource(code: string, fileName = "file.jsx"): string {
  const source = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const segments: string[] = [];
  const push = (text: string) => {
    const s = collapse(text);
    if (s) segments.push(s);
  };

  function objectLine(node: ts.ObjectLiteralExpression): void {
    const parts: string[] = [];
    const rest: ts.Node[] = [];
    for (const prop of node.properties) {
      const key = propertyName(prop);
      if (!key || !ts.isPropertyAssignment(prop)) {
        rest.push(prop);
        continue;
      }
      const lower = key.toLowerCase();
      const value = stringValue(prop.initializer);
      if (value !== null) {
        if (SKIPPED_KEYS.has(lower)) continue;
        const clean = collapse(value);
        if (!clean || !hasLetters(clean) || UI_NOISE.test(clean)) continue;
        if (/^https?:/i.test(clean)) {
          if (URL_KEYS.has(lower) && !ASSET_URL.test(clean)) parts.push(`${key}: ${clean}`);
          continue;
        }
        if (/^\//.test(clean) || ASSET_URL.test(clean)) continue;
        parts.push(`${key}: ${clean}`);
      } else if (
        ts.isArrayLiteralExpression(prop.initializer) &&
        prop.initializer.elements.length > 0 &&
        prop.initializer.elements.every((e) => stringValue(e) !== null)
      ) {
        if (!SKIPPED_KEYS.has(lower)) {
          const items = prop.initializer.elements.map((e) => collapse(stringValue(e) ?? "")).filter(Boolean);
          if (items.length) parts.push(`${key}: ${items.join(", ")}`);
        }
      } else {
        rest.push(prop.initializer);
      }
    }
    if (parts.length >= 2 || (parts.length === 1 && looksLikeProse(parts[0].split(": ").slice(1).join(": "), 3))) {
      push(parts.join("; "));
    }
    for (const node of rest) visit(node);
  }

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isTypeNode(node)) return;

    if (ts.isJsxText(node)) {
      const text = collapse(node.getText());
      if (text && hasLetters(text) && text.length > 1 && !/^[{}()<>;,.]+$/.test(text) && !CODE_LIKE.test(text)) {
        push(text);
      }
      return;
    }

    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText().toLowerCase();
      const init = node.initializer;
      const value = init && (stringValue(init) ?? (ts.isJsxExpression(init) && init.expression ? stringValue(init.expression) : null));
      if (value) {
        if (PROSE_ATTRIBUTES.has(name) && looksLikeProse(value, 1)) push(value);
        else if (LINK_ATTRIBUTES.has(name) && /^(mailto:|tel:|https?:)/i.test(value) && !ASSET_URL.test(value)) push(value);
        return;
      }
      if (init && ts.isJsxExpression(init) && init.expression && name !== "classname" && name !== "style") visit(init.expression);
      return;
    }

    if (ts.isObjectLiteralExpression(node)) {
      objectLine(node);
      return;
    }

    const text = stringValue(node);
    if (text !== null) {
      // Standalone strings only count in content positions (array items, variables, JSX expressions, ternary/&& branches).
      const parent = node.parent;
      const inContent =
        ts.isArrayLiteralExpression(parent) ||
        ts.isVariableDeclaration(parent) ||
        ts.isJsxExpression(parent) ||
        ts.isConditionalExpression(parent) ||
        (ts.isBinaryExpression(parent) &&
          (parent.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
            parent.operatorToken.kind === ts.SyntaxKind.BarBarToken));
      if (inContent && looksLikeProse(text, 4)) push(text);
      return;
    }

    ts.forEachChild(node, visit);
  }

  visit(source);

  // Drop exact repeats (nav labels, duplicated CTAs) but keep first-occurrence order.
  return [...new Set(segments)].join("\n");
}
