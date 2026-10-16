import { describe, expect, it } from "vitest";
import { MemoryCounterStore } from "@/src/server/counters/MemoryCounterStore";
import { ServiceBudget } from "@/src/server/budget/ServiceBudget";
import type { RuntimeSettings } from "@/src/settings/types";

const caps = { llmRequestsPerDay: 3, ttsCharsPerMonth: 100, sttRequestsPerMonth: 2 };

/** A mutable settings holder: tests flip values and the budget must follow without being rebuilt. */
function liveSettings(over: Partial<RuntimeSettings> = {}) {
  const value: RuntimeSettings = { voiceEnabled: true, maintenance: false, humanCheckEnabled: true, caps, ...over };
  return { value, reader: { current: async () => value } };
}

function make(over: Partial<RuntimeSettings> = {}, now = () => new Date("2026-11-11T10:00:00Z")) {
  const live = liveSettings(over);
  return { budget: new ServiceBudget(new MemoryCounterStore(), live.reader, now), settings: live.value };
}

describe("ServiceBudget", () => {
  it("is full when voice is enabled and nothing is exhausted", async () => {
    expect(await make().budget.status()).toEqual({ tier: "full", voiceAvailable: true });
  });

  it("is text_only when voice is switched off", async () => {
    expect(await make({ voiceEnabled: false }).budget.status()).toEqual({
      tier: "text_only",
      voiceAvailable: false,
    });
  });

  it("goes offline in maintenance mode", async () => {
    expect((await make({ maintenance: true }).budget.status()).tier).toBe("offline");
  });

  it("degrades to text_only once the TTS cap is reached, keeping chat alive", async () => {
    const { budget } = make();
    expect(await budget.reserve("tts", 60)).toBe(true);
    expect(await budget.reserve("tts", 40)).toBe(true); // exactly at cap
    expect(await budget.status()).toEqual({ tier: "text_only", voiceAvailable: false });
    expect(await budget.reserve("tts", 1)).toBe(false);
  });

  it("goes offline once the daily LLM cap is reached", async () => {
    const { budget } = make();
    for (let i = 0; i < 3; i++) expect(await budget.reserve("llm")).toBe(true);
    expect((await budget.status()).tier).toBe("offline");
    expect(await budget.reserve("llm")).toBe(false);
  });

  it("budgets reset when the day / month changes", async () => {
    let now = new Date("2026-11-11T10:00:00Z");
    const { budget } = make({}, () => now);
    for (let i = 0; i < 3; i++) await budget.reserve("llm");
    await budget.reserve("tts", 100);
    expect((await budget.status()).tier).toBe("offline");
    now = new Date("2026-11-12T10:00:00Z"); // next day: LLM resets, TTS (monthly) does not
    expect(await budget.status()).toEqual({ tier: "text_only", voiceAvailable: false });
    now = new Date("2026-12-01T10:00:00Z"); // next month: both reset
    expect(await budget.status()).toEqual({ tier: "full", voiceAvailable: true });
  });

  it("follows settings changes live — an admin flipping a switch takes effect on the next request", async () => {
    const { budget, settings } = make();
    expect((await budget.status()).voiceAvailable).toBe(true);
    settings.voiceEnabled = false;
    expect(await budget.status()).toEqual({ tier: "text_only", voiceAvailable: false });
    settings.maintenance = true;
    expect((await budget.status()).tier).toBe("offline");
    settings.maintenance = false;
    settings.voiceEnabled = true;
    expect((await budget.status()).tier).toBe("full");
  });

  it("applies a raised or lowered cap immediately, to spend that is already counted", async () => {
    const { budget, settings } = make();
    await budget.reserve("tts", 100);
    expect((await budget.status()).voiceAvailable).toBe(false); // at the 100 cap
    settings.caps = { ...settings.caps, ttsCharsPerMonth: 500 };
    expect((await budget.status()).voiceAvailable).toBe(true); // raised cap frees voice again
    expect(await budget.reserve("tts", 50)).toBe(true);
  });

  it("reports current usage for the admin page", async () => {
    const { budget } = make();
    await budget.reserve("llm");
    await budget.reserve("tts", 40);
    expect(await budget.usage()).toEqual({ llm: 1, tts: 40, stt: 0 });
  });
});
