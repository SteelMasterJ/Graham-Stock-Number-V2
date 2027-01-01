export type ValuationVerdict =
  | "undervalued"
  | "near-fair"
  | "overvalued"
  | "not-applicable";

export type AppTheme = "light" | "dark";

export interface StockProfileData {
  symbol: string;
  companyName: string;
  exchange: string | null;
  currency: string;
  sector: string | null;
  industry: string | null;
  description: string | null;
  currentPrice: number;
  bookValuePerShare: number | null;
  dilutedEpsTtm: number | null;
  annualDividendRate: number | null;
  dividendYieldPct: number | null;
  analystTargetPrice: number | null;
  peRatio: number | null;
  priceToBook: number | null;
  marketCap: number | null;
  /** ISO 8601 timestamp when the stock data was fetched */
  fetchedAt: string;
}

export interface GrahamValuation {
  grahamNumber: number | null;
  /** ((Graham Number - Current Price) / Current Price) * 100 */
  impliedUpsidePct: number | null;
  verdict: ValuationVerdict;
  verdictLabel: string;
  verdictSummary: string;
  naReason: string | null;
  isEpsUnhealthy: boolean;
  isBookValueUnhealthy: boolean;
}

export type StockApiErrorCode =
  | "INVALID_SYMBOL"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "UPSTREAM_ERROR";

export interface StockApiErrorResponse {
  error: string;
  code: StockApiErrorCode;
}
