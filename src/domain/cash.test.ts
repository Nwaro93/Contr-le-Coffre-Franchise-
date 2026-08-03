import { describe, expect, it } from "vitest";

import { calcBillets, calcPieces, calcRouleaux } from "./cash";

describe("cash calculations", () => {
  it("totals billets", () => {
    expect(
      calcBillets({
        "100 EUR": 1,
        "50 EUR": 2,
        "20 EUR": 3,
        "10 EUR": 4,
        "5 EUR": 5,
      }),
    ).toBe(325);
  });

  it("uses roll values for rouleaux", () => {
    expect(
      calcRouleaux({
        "2 EUR": 1,
        "1 EUR": 2,
        "0.50 EUR": 3,
        "0.20 EUR": 4,
        "0.10 EUR": 5,
        "0.05 EUR": 6,
        "0.02 EUR": 7,
        "0.01 EUR": 8,
      }),
    ).toBe(238);
  });

  it("uses coin values for pieces", () => {
    expect(
      calcPieces({
        "2 EUR": 3,
        "1 EUR": 4,
        "0.50 EUR": 5,
        "0.20 EUR": 6,
        "0.10 EUR": 7,
        "0.05 EUR": 8,
        "0.02 EUR": 9,
        "0.01 EUR": 10,
      }),
    ).toBeCloseTo(15.08);
  });

  it("counts missing denominations as zero", () => {
    expect(calcBillets({})).toBe(0);
    expect(calcRouleaux({ "2 EUR": 1 })).toBe(50);
    expect(calcPieces({ "0.01 EUR": 1 })).toBe(0.01);
  });
});
