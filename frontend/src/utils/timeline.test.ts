import { describe, expect, it } from "vitest";

import { monthLabels, shortDate } from "./timeline";

describe("shortDate", () => {
  it("writes the month only when it changes", () => {
    expect(shortDate("2026-03-04")).toBe("Mar 4");
    expect(shortDate("2026-03-07", "2026-03-04")).toBe("7");
    expect(shortDate("2026-03-04", "2026-02-22")).toBe("Mar 4");
  });
});

describe("monthLabels", () => {
  it("puts one label under the middle of each month", () => {
    const labels = monthLabels(["2026-03-04", "2026-03-07", "2026-04-16"], (index) => index / 2);
    expect(labels).toEqual([
      { month: "2026-03", label: "Mar", left: 0.25 },
      { month: "2026-04", label: "Apr", left: 1 },
    ]);
  });
});
