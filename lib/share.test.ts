import { describe, expect, it } from "vitest";
import { deadlinePhrase, marketUrl, shareLinks, shareMessage } from "./share";

describe("share text", () => {
  it("says 'before 2027' for year-end markets, even when the on-chain end is a second early", () => {
    expect(deadlinePhrase("2026-12-31T23:59:59+00:00")).toBe("before 2027");
    expect(deadlinePhrase("2027-01-01T00:00:00Z")).toBe("before 2027");
    expect(deadlinePhrase("2026-12-08T14:00:00Z")).toBe("by Dec 8, 14:00 UTC");
  });

  it("builds the open-market message from the live price", () => {
    expect(shareMessage({ service: "GitHub", phase: "open", yes: 0.904, windowEnd: "2026-12-31T23:59:59Z" })).toBe(
      "90% chance GitHub goes down before 2027. Trade it on Beckora 👇",
    );
  });

  it("describes resolved markets by outcome", () => {
    expect(shareMessage({ service: "Vercel", phase: "resolved_no", yes: 0, windowEnd: "2026-12-31T23:59:59Z" })).toMatch(/^Vercel stayed up/);
  });

  it("encodes each channel's link", () => {
    const l = shareLinks({ service: "OpenAI", phase: "open", yes: 0.5, windowEnd: "2026-12-31T23:59:59Z", url: "https://beckora.app/markets/x" });
    expect(l.text).toBe("50% chance OpenAI goes down before 2027. Trade it on Beckora 👇 https://beckora.app/markets/x");
    expect(l.whatsapp).toBe(`https://wa.me/?text=${encodeURIComponent(l.text)}`);
    expect(l.x.startsWith("https://x.com/intent/post?text=50%25%20chance")).toBe(true);
    expect(l.telegram).toContain(`url=${encodeURIComponent("https://beckora.app/markets/x")}`);
    expect(decodeURIComponent(l.telegram)).not.toMatch(/👇 https/);
  });
});

describe("marketUrl", () => {
  it("builds the link on the configured app URL, with or without a trailing slash", () => {
    expect(marketUrl("https://beckora.vercel.app", "abc")).toBe("https://beckora.vercel.app/markets/abc");
    expect(marketUrl("https://beckora.vercel.app/", "abc")).toBe("https://beckora.vercel.app/markets/abc");
  });
});
