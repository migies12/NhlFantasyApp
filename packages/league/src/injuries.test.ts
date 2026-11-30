import { describe, expect, it } from "vitest";
import { injuryLabel, injurySummary, isOut } from "./injuries";

describe("injury labels", () => {
  it("tags every IR flavour as IR and only day to day as maybe playing", () => {
    expect(["IR", "IR-LT", "IR-NR"].map((s) => injuryLabel(s).tag)).toEqual(["IR", "IR", "IR"]);
    expect(injuryLabel("DTD")).toMatchObject({ tag: "DTD", tone: "dtd" });
    expect(isOut("OUT") && isOut("SUSP") && !isOut("DTD")).toBe(true);
    expect(injuryLabel("SOMETHING-NEW").tag).toBe("OUT");
  });

  it("says what and when in one line, dropping return dates already past", () => {
    expect(injurySummary({ status: "IR-LT", injury: "Upper body", returnDate: "2026-12-06" }, "2026-11-29")).toBe("Long-term injured reserve: upper body. Expected back Sun, Dec 6.");
    expect(injurySummary({ status: "DTD", injury: null, returnDate: "2026-11-20" }, "2026-11-29")).toBe("Day to day.");
  });
});
