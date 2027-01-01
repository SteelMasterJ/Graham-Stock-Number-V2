import { describe, expect, it } from "vitest";
import {
  calculateGrahamValuation,
  formatCompactPercent,
  formatCurrency,
  formatDividend,
  formatFetchedAt,
  formatMarketCap,
  formatRatio,
  formatSignedPercent,
  isValidTicker,
  normalizeTicker,
} from "@/lib/graham";

describe("calculateGrahamValuation", () => {
  it("classifies a stock trading >5% below Graham Number as undervalued", () => {
    // sqrt(22.5 * 8 * 50) = sqrt(9000) ~= 94.8683
    // Current price 75 -> implied upside = (94.8683 - 75) / 75 * 100 ~= +26.49%
    const result = calculateGrahamValuation({
      dilutedEpsTtm: 8,
      bookValuePerShare: 50,
      currentPrice: 75,
    });

    expect(result.grahamNumber).toBeCloseTo(94.87, 2);
    expect(result.impliedUpsidePct).toBeCloseTo(26.49, 1);
    expect(result.verdict).toBe("undervalued");
    expect(result.verdictLabel).toBe("Undervalued");
    expect(result.isEpsUnhealthy).toBe(false);
    expect(result.isBookValueUnhealthy).toBe(false);
  });

  it("classifies a stock within +/-5% of Graham Number as near-fair", () => {
    // sqrt(22.5 * 4 * 10) = sqrt(900) = 30.00
    const slightlyBelow = calculateGrahamValuation({
      dilutedEpsTtm: 4,
      bookValuePerShare: 10,
      currentPrice: 29,
    });
    expect(slightlyBelow.grahamNumber).toBeCloseTo(30, 5);
    expect(slightlyBelow.verdict).toBe("near-fair");

    const slightlyAbove = calculateGrahamValuation({
      dilutedEpsTtm: 4,
      bookValuePerShare: 10,
      currentPrice: 31,
    });
    expect(slightlyAbove.verdict).toBe("near-fair");
  });

  it("classifies a stock trading >5% above Graham Number as overvalued", () => {
    // sqrt(22.5 * 4 * 10) = 30.00; price 50 -> -40%
    const result = calculateGrahamValuation({
      dilutedEpsTtm: 4,
      bookValuePerShare: 10,
      currentPrice: 50,
    });

    expect(result.grahamNumber).toBeCloseTo(30, 5);
    expect(result.impliedUpsidePct).toBeCloseTo(-40, 2);
    expect(result.verdict).toBe("overvalued");
  });

  it("guards against double-negative EPS and BVPS producing a fake positive root", () => {
    const result = calculateGrahamValuation({
      dilutedEpsTtm: -3.5,
      bookValuePerShare: -12,
      currentPrice: 25,
    });

    expect(result.grahamNumber).toBeNull();
    expect(result.impliedUpsidePct).toBeNull();
    expect(result.verdict).toBe("not-applicable");
    expect(result.isEpsUnhealthy).toBe(true);
    expect(result.isBookValueUnhealthy).toBe(true);
    expect(result.naReason).toMatch(/both/i);
  });

  it("marks negative EPS or missing BVPS as not-applicable and flags unhealthy field", () => {
    const negEps = calculateGrahamValuation({
      dilutedEpsTtm: -1.2,
      bookValuePerShare: 20,
      currentPrice: 30,
    });
    expect(negEps.grahamNumber).toBeNull();
    expect(negEps.verdict).toBe("not-applicable");
    expect(negEps.isEpsUnhealthy).toBe(true);
    expect(negEps.isBookValueUnhealthy).toBe(false);

    const missingBvps = calculateGrahamValuation({
      dilutedEpsTtm: 5,
      bookValuePerShare: null,
      currentPrice: 30,
    });
    expect(missingBvps.grahamNumber).toBeNull();
    expect(missingBvps.verdict).toBe("not-applicable");
    expect(missingBvps.isEpsUnhealthy).toBe(false);
    expect(missingBvps.isBookValueUnhealthy).toBe(true);
  });
});

describe("formatting and ticker validation helpers", () => {
  it("normalizes and validates US ticker symbols", () => {
    expect(normalizeTicker("  brk-b ")).toBe("BRK-B");
    expect(isValidTicker("AAPL")).toBe(true);
    expect(isValidTicker("BRK-B")).toBe(true);
    expect(isValidTicker("BF.B")).toBe(true);
    expect(isValidTicker("")).toBe(false);
    expect(isValidTicker("AAPL$%")).toBe(false);
    expect(isValidTicker("TOOLONGTICKERSYMBOL")).toBe(false);
  });

  it("formats currency, signed percent, ratios, market cap, and dividends cleanly", () => {
    expect(formatCurrency(123.456)).toBe("$123.46");
    expect(formatCurrency(null)).toBe("—");
    expect(formatSignedPercent(18.42)).toBe("+18.4%");
    expect(formatSignedPercent(-12.16)).toBe("-12.2%");
    expect(formatCompactPercent(18.6)).toBe("+19%");
    expect(formatCompactPercent(null)).toBe("N/A");
    expect(formatDividend(null, null, 100)).toBe("None");
    expect(formatDividend(0, 0, 100)).toBe("None");
    expect(formatDividend(2.5, null, 100)).toBe("$2.50 (2.50%)");
    expect(formatDividend(2.5, 2.48, 100)).toBe("$2.50 (2.48%)");
    expect(formatRatio(14.234)).toBe("14.23x");
    expect(formatRatio(null)).toBe("—");
    expect(formatMarketCap(2.5e12)).toBe("$2.50T");
    expect(formatMarketCap(145e9)).toBe("$145.00B");
    expect(formatMarketCap(850e6)).toBe("$850.00M");
    expect(formatFetchedAt("2026-12-31T20:20:00.000Z")).toMatch(/2026/);
  });
});
