import { describe, expect, it } from "vitest";
import { hasUnseenNews, newsAge } from "./news";

const now = Date.parse("2026-11-29T22:00:00Z"); // Sun 5 PM ET
const h = 3_600_000;

describe("news dot", () => {
  it("lights for recent news the user hasn't opened", () => {
    expect(hasUnseenNews(now - h, undefined, now)).toBe(true);
    expect(hasUnseenNews(now - h, now - 2 * h, now)).toBe(true);
  });
  it("stays off once opened, for old news and with no news", () => {
    expect(hasUnseenNews(now - 2 * h, now - h, now)).toBe(false);
    expect(hasUnseenNews(now - 80 * h, undefined, now)).toBe(false);
    expect(hasUnseenNews(undefined, undefined, now)).toBe(false);
  });
});

describe("newsAge", () => {
  it("words recent times", () => {
    expect(newsAge(now - 20_000, now)).toBe("Just now");
    expect(newsAge(now - 25 * 60_000, now)).toBe("25m ago");
    expect(newsAge(now - 3 * h, now)).toBe("3h ago");
  });
  it("uses days for older items", () => {
    expect(newsAge(Date.parse("2026-11-28T20:00:00Z"), now)).toBe("Yesterday");
    expect(newsAge(Date.parse("2026-11-26T20:00:00Z"), now)).toBe("Thu");
    expect(newsAge(Date.parse("2026-11-12T20:00:00Z"), now)).toBe("Nov 12");
  });
});
