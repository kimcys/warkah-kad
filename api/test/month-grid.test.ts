import { describe, expect, it } from "vitest";
import { monthCells } from "../../src/lib/month-grid.js";

const column = (y: number, m: number, d: number) => monthCells(y, m).indexOf(d) % 7;   // 0 = Ahad

describe("the live preview's month calendar", () => {
  it("puts 19 December 2026 under Sabtu, once, in a 31-day month", () => {
    const cells = monthCells(2026, 12);
    expect(column(2026, 12, 19)).toBe(6);
    expect(cells.filter((n: number) => n > 0)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
  });
  it("starts August 2027 on Ahad and handles a leap February", () => {
    expect(monthCells(2027, 8)[0]).toBe(1);
    expect(Math.max(...monthCells(2028, 2))).toBe(29);
    expect(column(2028, 2, 29)).toBe(2);
  });
});
