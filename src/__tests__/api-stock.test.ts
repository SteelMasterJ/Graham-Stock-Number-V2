import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { StockProfileData } from "@/lib/types";

const mockFetchStockFromYahoo = vi.fn();

vi.mock("@/lib/stockProvider", async () => {
  const actual = await vi.importActual<typeof import("@/lib/stockProvider")>(
    "@/lib/stockProvider"
  );
  return {
    ...actual,
    fetchStockFromYahoo: (...args: unknown[]) => mockFetchStockFromYahoo(...args),
  };
});

import { GET } from "@/app/api/stock/route";
import { clearServerStockCache, StockLookupError } from "@/lib/stockProvider";

const SAMPLE_STOCK: StockProfileData = {
  symbol: "AAPL",
  companyName: "Apple Inc.",
  exchange: "NASDAQ",
  currency: "USD",
  sector: "Technology",
  industry: "Consumer Electronics",
  description: "Apple designs consumer electronics and software.",
  currentPrice: 200,
  bookValuePerShare: 4.5,
  dilutedEpsTtm: 6.5,
  annualDividendRate: 1.0,
  dividendYieldPct: 0.5,
  analystTargetPrice: 225,
  peRatio: 30.77,
  priceToBook: 44.44,
  marketCap: 3.1e12,
  fetchedAt: "2026-12-31T20:00:00.000Z",
};

describe("GET /api/stock", () => {
  beforeEach(() => {
    clearServerStockCache();
    mockFetchStockFromYahoo.mockReset();
  });

  it("returns 400 for missing or invalid ticker symbols", async () => {
    const emptyRes = await GET(new NextRequest("http://localhost/api/stock"));
    expect(emptyRes.status).toBe(400);

    const badRes = await GET(
      new NextRequest("http://localhost/api/stock?symbol=BAD$$$")
    );
    expect(badRes.status).toBe(400);
    const body = await badRes.json();
    expect(body.code).toBe("INVALID_SYMBOL");
  });

  it("caches valid responses and bypasses cache on refresh=1", async () => {
    mockFetchStockFromYahoo.mockResolvedValueOnce(SAMPLE_STOCK);

    const first = await GET(
      new NextRequest("http://localhost/api/stock?symbol=aapl")
    );
    expect(first.status).toBe(200);
    expect(first.headers.get("X-Stock-Cache")).toBe("MISS");
    expect(first.headers.get("Cache-Control")).toBe("no-store");
    expect(await first.json()).toEqual(SAMPLE_STOCK);
    expect(mockFetchStockFromYahoo).toHaveBeenCalledTimes(1);

    const second = await GET(
      new NextRequest("http://localhost/api/stock?symbol=AAPL")
    );
    expect(second.status).toBe(200);
    expect(second.headers.get("X-Stock-Cache")).toBe("HIT");
    expect(second.headers.get("Cache-Control")).toBe("no-store");
    expect(mockFetchStockFromYahoo).toHaveBeenCalledTimes(1);

    const updatedStock = {
      ...SAMPLE_STOCK,
      currentPrice: 205,
      fetchedAt: "2026-12-31T20:30:00.000Z",
    };
    mockFetchStockFromYahoo.mockResolvedValueOnce(updatedStock);

    const refreshed = await GET(
      new NextRequest("http://localhost/api/stock?symbol=AAPL&refresh=1")
    );
    expect(refreshed.status).toBe(200);
    expect(refreshed.headers.get("X-Stock-Cache")).toBe("MISS");
    expect((await refreshed.json()).currentPrice).toBe(205);
    expect(mockFetchStockFromYahoo).toHaveBeenCalledTimes(2);

    // Immediate repeated refresh=1 honors the short per-symbol cooldown
    const throttled = await GET(
      new NextRequest("http://localhost/api/stock?symbol=AAPL&refresh=1")
    );
    expect(throttled.status).toBe(200);
    expect(throttled.headers.get("X-Stock-Cache")).toBe("HIT");
    expect((await throttled.json()).currentPrice).toBe(205);
    expect(mockFetchStockFromYahoo).toHaveBeenCalledTimes(2);
  });

  it("propagates structured StockLookupError status codes", async () => {
    mockFetchStockFromYahoo.mockRejectedValueOnce(
      new StockLookupError("Not found", 404, "NOT_FOUND")
    );

    const res = await GET(
      new NextRequest("http://localhost/api/stock?symbol=ZZZZZ")
    );
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.code).toBe("NOT_FOUND");
    expect(body.error).toBe("Not found");
  });

  it("caches responses under both requested and canonical symbols", async () => {
    const brkStock: StockProfileData = {
      ...SAMPLE_STOCK,
      symbol: "BRK-B",
      companyName: "Berkshire Hathaway Inc.",
    };
    mockFetchStockFromYahoo.mockResolvedValueOnce(brkStock);

    const first = await GET(
      new NextRequest("http://localhost/api/stock?symbol=BRK.B")
    );
    expect(first.status).toBe(200);
    expect(first.headers.get("X-Stock-Cache")).toBe("MISS");
    expect((await first.json()).symbol).toBe("BRK-B");

    const canonicalHit = await GET(
      new NextRequest("http://localhost/api/stock?symbol=BRK-B")
    );
    expect(canonicalHit.status).toBe(200);
    expect(canonicalHit.headers.get("X-Stock-Cache")).toBe("HIT");
    expect(mockFetchStockFromYahoo).toHaveBeenCalledTimes(1);
  });
});
