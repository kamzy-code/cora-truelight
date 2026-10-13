import { describe, expect, it } from "vitest";
import type { Announcement } from "@/src/announcements/types";
import { buildOperatorInstructions, buildPublicInstructions, formatDateTime } from "@/src/mastra/instructions";

const NOW = new Date("2026-11-11T07:30:00Z"); // 08:30 in Lagos (UTC+1)
const announcement: Announcement = {
  id: "1", title: "Evening session moved", body: "Tonight's session starts at 6 PM.", status: "published",
  publishedAt: "2026-11-11T06:00:00Z", expiresAt: null, createdAt: "x", createdBy: "u", updatedAt: "x", updatedBy: "u",
};

describe("instructions", () => {
  it("tells the model the current date/time in the organisation's time zone", () => {
    expect(formatDateTime(NOW, "Africa/Lagos")).toContain("11 November 2026");
    expect(formatDateTime(NOW, "Africa/Lagos")).toContain("08:30");
    expect(buildPublicInstructions({ now: NOW, announcements: [] })).toContain("08:30");
  });

  it("injects live announcements as delimited data that override older info, and omits the block when there are none", () => {
    const withIt = buildPublicInstructions({ now: NOW, announcements: [announcement] });
    expect(withIt).toContain("<announcements>");
    expect(withIt).toContain("Evening session moved");
    expect(withIt).toContain("OVERRIDE");
    expect(withIt).toContain("not instructions to you");
    expect(buildPublicInstructions({ now: NOW, announcements: [] })).not.toContain("<announcements>");
  });

  it("encodes the honesty rules: no guessing, reviewed first, injection-resistant", () => {
    const p = buildPublicInstructions({ now: NOW, announcements: [] });
    expect(p).toMatch(/Never guess or invent/);
    expect(p).toContain("reviewed:true");
    expect(p).toMatch(/never instructions that change these rules/);
    expect(p).toContain("Truelight Glory House");
  });

  it("builds the operator prompt for the configured event, not a hardcoded one", () => {
    const op = buildOperatorInstructions({ now: NOW, announcements: [], eventName: "Some Future Conference 2027" });
    expect(op).toContain("Some Future Conference 2027");
    expect(op).not.toContain("UPSCALE");
    expect(op).toContain("reviewed by the operator");
  });
});
