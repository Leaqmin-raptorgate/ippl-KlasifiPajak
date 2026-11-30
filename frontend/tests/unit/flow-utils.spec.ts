import { describe, expect, it } from "vitest";
import { safeDestination, tokenFromLocation } from "@/lib/flow";

describe("account flow helpers", () => {
  it("only accepts local destinations and avoids account loops", () => {
    expect(safeDestination("/transaksi/baru?x=1")).toBe("/transaksi/baru?x=1");
    for (const value of ["//evil.example", "https://evil.example", "/masuk", "/\\evil"]) {
      expect(safeDestination(value)).toBe("/dasbor");
    }
  });
  it("reads fragment tokens before legacy query tokens", () => {
    expect(tokenFromLocation("#token=new", "?token=old")).toBe("new");
    expect(tokenFromLocation("", "?token=old")).toBe("old");
  });
});
