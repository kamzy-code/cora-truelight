import type { CoraResponse, Guest, ResponseCategory } from "@/src/types";
import responsesJson from "@/src/data/responses.json";
import guestsJson from "@/src/data/guests.json";

// JSON imports infer literal `string` for category/type — cast once at the
// boundary so all downstream code sees proper union types.
const responses = responsesJson as unknown as CoraResponse[];
const guests = guestsJson as unknown as Guest[];

const responseById = new Map<string, CoraResponse>(
  responses.map((r) => [r.id, r])
);

const guestById = new Map<string, Guest>(guests.map((g) => [g.id, g]));

const responsesByCategory = new Map<ResponseCategory, CoraResponse[]>();
for (const r of responses) {
  const list = responsesByCategory.get(r.category) ?? [];
  list.push(r);
  responsesByCategory.set(r.category, list);
}

/** All registered responses. */
export function getAllResponses(): readonly CoraResponse[] {
  return responses;
}

/** Single response by ID, or undefined. */
export function getResponseById(id: string): CoraResponse | undefined {
  return responseById.get(id);
}

/** All responses in a given category. */
export function getResponsesByCategory(category: ResponseCategory): CoraResponse[] {
  return responsesByCategory.get(category) ?? [];
}

/** All registered guests. */
export function getAllGuests(): readonly Guest[] {
  return guests;
}

/** Single guest by ID, or undefined. */
export function getGuestById(id: string): Guest | undefined {
  return guestById.get(id);
}
