import type { CoraResponse, Conversation, Guest, ResponseCategory } from "@/src/types";
import responsesJson from "@/src/data/responses.json";
import guestsJson from "@/src/data/guests.json";

// JSON imports infer literal `string` for category/type — cast once at the
// boundary so all downstream code sees proper union types.
const seedResponses = responsesJson as unknown as CoraResponse[];
const guests = guestsJson as unknown as Guest[];

const guestById = new Map<string, Guest>(guests.map((g) => [g.id, g]));

// Response/conversation cache. Seeded synchronously from the bundled JSON at
// import time (zero network involved) so playback of the original responses
// never depends on the Mongo fetch resolving — see hydrateLibraryCache below
// for how this gets layered with live data. This module intentionally has no
// dependency on React/Zustand: CoraController's PLAY_RESPONSE handler and
// CoraConfig.needsConfirmation() both call these getters imperatively,
// outside any render, and must stay synchronous.
const responseById = new Map<string, CoraResponse>();
const responsesByCategory = new Map<ResponseCategory, CoraResponse[]>();
const conversationById = new Map<string, Conversation>();

function rebuildCache(responses: readonly CoraResponse[], conversations: readonly Conversation[]): void {
  responseById.clear();
  responsesByCategory.clear();
  conversationById.clear();

  for (const response of responses) {
    responseById.set(response.id, response);
    const list = responsesByCategory.get(response.category) ?? [];
    list.push(response);
    responsesByCategory.set(response.category, list);
  }
  for (const conversation of conversations) {
    conversationById.set(conversation.id, conversation);
  }
}

rebuildCache(seedResponses, []);

/**
 * Replaces the cache with a freshly-fetched snapshot (from GET /api/library).
 * Refuses a successful-but-empty result if the current cache is non-empty —
 * guards against a transient empty read (e.g. a flaky query) wiping out
 * otherwise-working data. Purely imperative Map bookkeeping; callers that
 * also need React to re-render (OperatorPanel, ConversationBrowser, ...)
 * are responsible for separately updating the Zustand `library` slice — see
 * useLibraryHydration.ts.
 */
export function hydrateLibraryCache(responses: readonly CoraResponse[], conversations: readonly Conversation[]): void {
  if (responses.length === 0 && conversations.length === 0 && responseById.size > 0) {
    return;
  }
  rebuildCache(responses, conversations);
}

/** Fetches GET /api/library and hydrates the cache from it. Throws on network/HTTP failure — callers decide how to surface that (the existing seeded cache is left untouched either way). */
export async function refetchLibrary(): Promise<void> {
  const res = await fetch("/api/library");
  if (!res.ok) throw new Error(`GET /api/library failed: ${res.status}`);
  const data = (await res.json()) as { responses: CoraResponse[]; conversations: Conversation[] };
  hydrateLibraryCache(data.responses, data.conversations);
}

/** All registered responses (standalone + conversation parts). */
export function getAllResponses(): readonly CoraResponse[] {
  return Array.from(responseById.values());
}

/** Single response by ID, or undefined. */
export function getResponseById(id: string): CoraResponse | undefined {
  return responseById.get(id);
}

/** All responses in a given category. */
export function getResponsesByCategory(category: ResponseCategory): CoraResponse[] {
  return responsesByCategory.get(category) ?? [];
}

/** Responses not part of any conversation. */
export function getStandaloneResponses(): CoraResponse[] {
  return getAllResponses().filter((r) => !r.conversationId);
}

/** Responses flagged for the Quick Responses grid, regardless of standalone/conversation-part status. */
export function getQuickResponses(): CoraResponse[] {
  return getAllResponses().filter((r) => r.isQuickResponse);
}

/** All conversations. */
export function getAllConversations(): Conversation[] {
  return Array.from(conversationById.values());
}

/** Single conversation by ID, or undefined. */
export function getConversationById(id: string): Conversation | undefined {
  return conversationById.get(id);
}

/** A conversation's parts, ordered. */
export function getConversationParts(conversationId: string): CoraResponse[] {
  return getAllResponses()
    .filter((r) => r.conversationId === conversationId)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** All registered guests. */
export function getAllGuests(): readonly Guest[] {
  return guests;
}

/** Single guest by ID, or undefined. */
export function getGuestById(id: string): Guest | undefined {
  return guestById.get(id);
}
