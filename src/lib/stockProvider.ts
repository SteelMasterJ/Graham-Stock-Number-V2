import YahooFinance from "yahoo-finance2";
import { normalizeTicker } from "./graham";
import type { StockProfileData } from "./types";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

const SERVER_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const REFRESH_COOLDOWN_MS = 15 * 1000; // 15 seconds
const MAX_CACHE_ENTRIES = 200;

interface CacheEntry {
  data: StockProfileData;
  expiresAt: number;
}

const stockCache = new Map<string, CacheEntry>();
const lastRefreshAt = new Map<string, number>();

export function clearServerStockCache(): void {
  stockCache.clear();
  lastRefreshAt.clear();
}

export function isRefreshCoolingDown(symbol: string): boolean {
  const refreshedAt = lastRefreshAt.get(symbol);
  if (refreshedAt === undefined) return false;
  if (Date.now() - refreshedAt < REFRESH_COOLDOWN_MS) {
    return true;
  }
  lastRefreshAt.delete(symbol);
  return false;
}

export function markSymbolRefreshed(symbol: string): void {
  if (lastRefreshAt.has(symbol)) {
    lastRefreshAt.delete(symbol);
  } else if (lastRefreshAt.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = lastRefreshAt.keys().next().value;
    if (oldestKey) lastRefreshAt.delete(oldestKey);
  }
  lastRefreshAt.set(symbol, Date.now());
}

export function getCachedStock(symbol: string): StockProfileData | null {
  const entry = stockCache.get(symbol);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    stockCache.delete(symbol);
    return null;
  }
  return entry.data;
}

export function setCachedStock(symbol: string, data: StockProfileData): void {
  if (stockCache.has(symbol)) {
    stockCache.delete(symbol);
  } else if (stockCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = stockCache.keys().next().value;
    if (oldestKey) stockCache.delete(oldestKey);
  }
  stockCache.set(symbol, {
    data,
    expiresAt: Date.now() + SERVER_CACHE_TTL_MS,
  });
}

export class StockLookupError extends Error {
  readonly status: number;
  readonly code: "INVALID_SYMBOL" | "NOT_FOUND" | "RATE_LIMITED" | "UPSTREAM_ERROR";

  constructor(
    message: string,
    status: number,
    code: "INVALID_SYMBOL" | "NOT_FOUND" | "RATE_LIMITED" | "UPSTREAM_ERROR"
  ) {
    super(message);
    this.name = "StockLookupError";
    this.status = status;
    this.code = code;
  }
}

function toFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function fetchStockFromYahoo(
  symbol: string
): Promise<StockProfileData> {
  try {
    const summary = await yahooFinance.quoteSummary(symbol, {
      modules: [
        "price",
        "summaryDetail",
        "defaultKeyStatistics",
        "financialData",
        "assetProfile",
      ],
    });

    const price = summary.price;
    const summaryDetail = summary.summaryDetail;
    const keyStats = summary.defaultKeyStatistics;
    const financialData = summary.financialData;
    const assetProfile = summary.assetProfile;

    const currentPrice =
      toFiniteNumber(price?.regularMarketPrice) ??
      toFiniteNumber(financialData?.currentPrice);

    const companyName =
      toNonEmptyString(price?.longName) ??
      toNonEmptyString(price?.shortName) ??
      null;

    if (currentPrice === null || !companyName) {
      throw new StockLookupError(
        `No stock profile found for "${symbol}". Please check the US ticker symbol and try again.`,
        404,
        "NOT_FOUND"
      );
    }

    const rawDividendYield = toFiniteNumber(summaryDetail?.dividendYield);
    const dividendYieldPct =
      rawDividendYield !== null ? rawDividendYield * 100 : null;

    return {
      symbol: normalizeTicker(toNonEmptyString(price?.symbol) ?? symbol),
      companyName,
      exchange:
        toNonEmptyString(price?.exchangeName) ??
        toNonEmptyString(price?.exchange),
      currency: toNonEmptyString(price?.currency) ?? "USD",
      sector: toNonEmptyString(assetProfile?.sector),
      industry: toNonEmptyString(assetProfile?.industry),
      description: toNonEmptyString(assetProfile?.longBusinessSummary),
      currentPrice,
      bookValuePerShare: toFiniteNumber(keyStats?.bookValue),
      dilutedEpsTtm: toFiniteNumber(keyStats?.trailingEps),
      annualDividendRate: toFiniteNumber(summaryDetail?.dividendRate),
      dividendYieldPct,
      analystTargetPrice: toFiniteNumber(financialData?.targetMeanPrice),
      peRatio: toFiniteNumber(summaryDetail?.trailingPE),
      priceToBook: toFiniteNumber(keyStats?.priceToBook),
      marketCap:
        toFiniteNumber(price?.marketCap) ??
        toFiniteNumber(summaryDetail?.marketCap),
      fetchedAt: new Date().toISOString(),
    };
  } catch (err: unknown) {
    if (err instanceof StockLookupError) {
      throw err;
    }

    const message = err instanceof Error ? err.message : String(err);
    const lower = message.toLowerCase();

    if (
      lower.includes("not found") ||
      lower.includes("quote not found") ||
      lower.includes("no fundamentals data found") ||
      lower.includes("404")
    ) {
      throw new StockLookupError(
        `Stock ticker "${symbol}" was not found. Double-check the symbol and try again.`,
        404,
        "NOT_FOUND"
      );
    }

    if (lower.includes("429") || lower.includes("too many requests")) {
      throw new StockLookupError(
        "The market data provider is temporarily rate-limiting requests. Please wait a moment and try again.",
        429,
        "RATE_LIMITED"
      );
    }

    throw new StockLookupError(
      `Unable to reach the market data provider for "${symbol}". Please try again shortly.`,
      502,
      "UPSTREAM_ERROR"
    );
  }
}
