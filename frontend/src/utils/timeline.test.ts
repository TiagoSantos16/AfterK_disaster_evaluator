import { describe, expect, it } from "vitest";

import { shortDate } from "./timeline";

describe("shortDate", () => {
  it("writes the month only when it changes", () => {
    expect(shortDate("2026-03-04")).toBe("Mar 4");
    expect(shortDate("2026-03-07", "2026-03-04")).toBe("7");
    expect(shortDate("2026-03-04", "2026-02-22")).toBe("Mar 4");
  });
});
