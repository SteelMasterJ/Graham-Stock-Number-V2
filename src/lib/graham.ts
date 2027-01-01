import type { GrahamValuation, StockProfileData } from "./types";

/**
 * Benjamin Graham's defensive formula multiplier:
 * Max P/E (15) * Max P/B (1.5) = 22.5
 */
export const GRAHAM_MULTIPLIER = 22.5;

/**
 * Stocks trading within +/-5% of their Graham Number are classified as
 * "Near Fair Value".
 */
export const FAIR_VALUE_BAND_PCT = 5;

const TICKER_PATTERN = /^[A-Z0-9.\-^]{1,10}$/;

export function normalizeTicker(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidTicker(raw: string): boolean {
  return TICKER_PATTERN.test(normalizeTicker(raw));
}

function isFinitePositive(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function calculateGrahamValuation(
  stock: Pick<
    StockProfileData,
    "dilutedEpsTtm" | "bookValuePerShare" | "currentPrice"
  >
): GrahamValuation {
  const { dilutedEpsTtm, bookValuePerShare, currentPrice } = stock;

  const isEpsUnhealthy = !isFinitePositive(dilutedEpsTtm);
  const isBookValueUnhealthy = !isFinitePositive(bookValuePerShare);

  // Guard against negative * negative producing a false positive square root
  if (isEpsUnhealthy || isBookValueUnhealthy) {
    let naReason: string;
    if (isEpsUnhealthy && isBookValueUnhealthy) {
      naReason =
        "Both Diluted EPS (TTM) and Book Value Per Share must be positive to compute the Graham Number.";
    } else if (isEpsUnhealthy) {
      naReason =
        dilutedEpsTtm !== null && dilutedEpsTtm <= 0
          ? "Diluted EPS (TTM) is zero or negative, so the Graham Number is not applicable."
          : "Diluted EPS (TTM) data is unavailable for this ticker.";
    } else {
      naReason =
        bookValuePerShare !== null && bookValuePerShare <= 0
          ? "Book Value Per Share is zero or negative, so the Graham Number is not applicable."
          : "Book Value Per Share data is unavailable for this ticker.";
    }

    return {
      grahamNumber: null,
      impliedUpsidePct: null,
      verdict: "not-applicable",
      verdictLabel: "Not Applicable",
      verdictSummary: naReason,
      naReason,
      isEpsUnhealthy,
      isBookValueUnhealthy,
    };
  }

  const grahamNumber = Math.sqrt(
    GRAHAM_MULTIPLIER * dilutedEpsTtm * bookValuePerShare
  );

  const impliedUpsidePct = isFinitePositive(currentPrice)
    ? ((grahamNumber - currentPrice) / currentPrice) * 100
    : null;

  if (impliedUpsidePct === null) {
    return {
      grahamNumber,
      impliedUpsidePct: null,
      verdict: "not-applicable",
      verdictLabel: "Not Applicable",
      verdictSummary: "Current market price is unavailable for comparison.",
      naReason: "Current market price is unavailable.",
      isEpsUnhealthy: false,
      isBookValueUnhealthy: false,
    };
  }

  if (impliedUpsidePct > FAIR_VALUE_BAND_PCT) {
    return {
      grahamNumber,
      impliedUpsidePct,
      verdict: "undervalued",
      verdictLabel: "Undervalued",
      verdictSummary: `Trading below Graham's defensive value ceiling with ${formatSignedPercent(impliedUpsidePct)} implied upside.`,
      naReason: null,
      isEpsUnhealthy: false,
      isBookValueUnhealthy: false,
    };
  }

  if (impliedUpsidePct < -FAIR_VALUE_BAND_PCT) {
    return {
      grahamNumber,
      impliedUpsidePct,
      verdict: "overvalued",
      verdictLabel: "Overvalued",
      verdictSummary: `Trading above Graham's defensive value ceiling (${formatSignedPercent(impliedUpsidePct)} vs. Graham Number).`,
      naReason: null,
      isEpsUnhealthy: false,
      isBookValueUnhealthy: false,
    };
  }

  return {
    grahamNumber,
    impliedUpsidePct,
    verdict: "near-fair",
    verdictLabel: "Near Fair Value",
    verdictSummary: `Trading within ±${FAIR_VALUE_BAND_PCT}% of Graham's defensive value ceiling (${formatSignedPercent(impliedUpsidePct)}).`,
    naReason: null,
    isEpsUnhealthy: false,
    isBookValueUnhealthy: false,
  };
}

export function formatCurrency(
  value: number | null | undefined,
  currency = "USD"
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

export function formatSignedPercent(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }
  const rounded = Math.abs(value) < 0.05 ? 0 : value;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(1)}%`;
}

export function formatCompactPercent(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "N/A";
  }
  const rounded = Math.round(value);
  if (rounded === 0) return "0%";
  return `${rounded > 0 ? "+" : ""}${rounded}%`;
}

export function formatDividend(
  rate: number | null | undefined,
  yieldPct: number | null | undefined,
  currentPrice: number | null | undefined,
  currency = "USD"
): string {
  if (!isFinitePositive(rate)) {
    return "None";
  }
  const computedYield =
    typeof yieldPct === "number" && Number.isFinite(yieldPct) && yieldPct >= 0
      ? yieldPct
      : isFinitePositive(currentPrice)
        ? (rate / currentPrice) * 100
        : null;

  const rateText = formatCurrency(rate, currency);
  if (computedYield === null) {
    return rateText;
  }
  return `${rateText} (${computedYield.toFixed(2)}%)`;
}

export function formatRatio(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }
  return `${value.toFixed(2)}x`;
}

export function formatMarketCap(
  value: number | null | undefined,
  currency = "USD"
): string {
  if (!isFinitePositive(value)) {
    return "—";
  }
  const prefix = currency === "USD" || !currency ? "$" : `${currency} `;
  if (value >= 1e12) return `${prefix}${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `${prefix}${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `${prefix}${(value / 1e6).toFixed(2)}M`;
  return formatCurrency(value, currency);
}

export function formatFetchedAt(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return "Unknown time";
  }
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}
