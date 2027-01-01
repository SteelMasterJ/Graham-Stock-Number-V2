import { NextRequest, NextResponse } from "next/server";
import { isValidTicker, normalizeTicker } from "@/lib/graham";
import {
  fetchStockFromYahoo,
  getCachedStock,
  isRefreshCoolingDown,
  markSymbolRefreshed,
  setCachedStock,
  StockLookupError,
} from "@/lib/stockProvider";

export async function GET(request: NextRequest) {
  const rawSymbol = request.nextUrl.searchParams.get("symbol") ?? "";
  const refresh = request.nextUrl.searchParams.get("refresh") === "1";
  const symbol = normalizeTicker(rawSymbol);

  if (!symbol || !isValidTicker(symbol)) {
    return NextResponse.json(
      {
        error:
          "Please enter a valid stock ticker symbol (1–10 letters, numbers, dots, or hyphens).",
        code: "INVALID_SYMBOL",
      },
      { status: 400 }
    );
  }

  if (!refresh || isRefreshCoolingDown(symbol)) {
    const cached = getCachedStock(symbol);
    if (cached) {
      return NextResponse.json(cached, {
        status: 200,
        headers: { "X-Stock-Cache": "HIT" },
      });
    }
  }

  try {
    const profile = await fetchStockFromYahoo(symbol);
    setCachedStock(symbol, profile);
    if (refresh) {
      markSymbolRefreshed(symbol);
    }
    return NextResponse.json(profile, {
      status: 200,
      headers: { "X-Stock-Cache": "MISS" },
    });
  } catch (err: unknown) {
    if (err instanceof StockLookupError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }

    return NextResponse.json(
      {
        error: "An unexpected error occurred while fetching stock data.",
        code: "UPSTREAM_ERROR",
      },
      { status: 502 }
    );
  }
}
