"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  JsIcon,
  JsNavItem,
  JsPanel,
} from "@steelmasterj/js-components-react";
import { isValidTicker, normalizeTicker } from "@/lib/graham";
import type {
  AppTheme,
  StockApiErrorResponse,
  StockProfileData,
} from "@/lib/types";
import { AboutModal } from "./AboutModal";
import { SessionSidebar } from "./SessionSidebar";
import { StockProfile } from "./StockProfile";
import { TickerLookupForm } from "./TickerLookupForm";
import styles from "./GrahamWorkspace.module.css";

const STORAGE_KEY_HISTORY = "graham_stock_number_v2_history";
const STORAGE_KEY_THEME = "graham_stock_number_v2_theme";
const MAX_STORED_STOCKS = 50;

function readStoredStocks(): StockProfileData[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_HISTORY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is StockProfileData =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as StockProfileData).symbol === "string" &&
          typeof (item as StockProfileData).companyName === "string" &&
          Number.isFinite((item as StockProfileData).currentPrice) &&
          typeof (item as StockProfileData).currency === "string" &&
          typeof (item as StockProfileData).fetchedAt === "string"
      )
      .slice(0, MAX_STORED_STOCKS);
  } catch {
    return [];
  }
}

function saveStoredStocks(stocks: StockProfileData[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(stocks));
  } catch {
    // Ignore storage quota / privacy mode failures gracefully
  }
}

function readStoredTheme(): AppTheme {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY_THEME);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // Ignore storage errors
  }
  return "light";
}

export function GrahamWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [stocks, setStocks] = useState<StockProfileData[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [theme, setTheme] = useState<AppTheme>("light");
  const [aboutOpen, setAboutOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [loadingLookup, setLoadingLookup] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const stocksRef = useRef<StockProfileData[]>([]);
  stocksRef.current = stocks;

  const routerRef = useRef(router);
  routerRef.current = router;

  const lastAutoFetchedRef = useRef<string | null>(null);
  const lookupControllerRef = useRef<AbortController | null>(null);
  const refreshControllerRef = useRef<AbortController | null>(null);

  const abortPendingRequests = useCallback(() => {
    lookupControllerRef.current?.abort();
    lookupControllerRef.current = null;
    setLoadingLookup(false);
    refreshControllerRef.current?.abort();
    refreshControllerRef.current = null;
    setRefreshing(false);
  }, []);

  const closeMobileDrawer = useCallback(() => {
    setMobileDrawerOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      lookupControllerRef.current?.abort();
      refreshControllerRef.current?.abort();
    };
  }, []);

  // Hydrate saved history and theme from localStorage once on mount
  useEffect(() => {
    const savedStocks = readStoredStocks();
    const savedTheme = readStoredTheme();
    setStocks(savedStocks);
    stocksRef.current = savedStocks;
    setTheme(savedTheme);
    document.documentElement.dataset.theme = savedTheme;
    setHydrated(true);
  }, []);

  const toggleTheme = () => {
    const next: AppTheme = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(STORAGE_KEY_THEME, next);
    } catch {
      // Ignore storage errors
    }
  };

  const upsertStock = useCallback((profile: StockProfileData) => {
    setStocks((prev) => {
      const next = [
        profile,
        ...prev.filter((item) => item.symbol !== profile.symbol),
      ].slice(0, MAX_STORED_STOCKS);
      saveStoredStocks(next);
      return next;
    });
  }, []);

  const fetchStockProfile = useCallback(
    async (
      symbol: string,
      refresh = false,
      signal?: AbortSignal
    ): Promise<StockProfileData> => {
      const params = new URLSearchParams({ symbol });
      if (refresh) params.set("refresh", "1");

      const url = `/api/stock?${params.toString()}`;
      const response = signal ? await fetch(url, { signal }) : await fetch(url);
      const data = (await response.json().catch(() => null)) as
        | StockProfileData
        | StockApiErrorResponse
        | null;

      if (!response.ok) {
        const message =
          data && "error" in data && typeof data.error === "string"
            ? data.error
            : `Unable to load data for "${symbol}" (HTTP ${response.status}).`;
        throw new Error(message);
      }

      if (!data || !("symbol" in data)) {
        throw new Error(`Received an unexpected response for "${symbol}".`);
      }

      return data;
    },
    []
  );

  const rawUrlTicker = searchParams.get("ticker");
  const urlTicker = rawUrlTicker ? normalizeTicker(rawUrlTicker) : null;

  const activeStock = urlTicker
    ? stocks.find((item) => item.symbol === urlTicker) ?? null
    : null;

  // Support shareable /?ticker=SYMBOL links & browser Back/Forward without duplicate calls
  useEffect(() => {
    if (!hydrated || !urlTicker) {
      lastAutoFetchedRef.current = null;
      return;
    }

    const cached = stocksRef.current.find((item) => item.symbol === urlTicker);
    if (cached) {
      setLookupError(null);
      return;
    }

    if (lastAutoFetchedRef.current === urlTicker) {
      return;
    }
    lastAutoFetchedRef.current = urlTicker;

    if (!isValidTicker(urlTicker)) {
      setLookupError(
        `"${urlTicker}" is not a valid ticker symbol. Enter a valid US stock ticker below.`
      );
      return;
    }

    const controller = new AbortController();
    setLoadingLookup(true);
    setLookupError(null);

    fetchStockProfile(urlTicker, false, controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) return;
        upsertStock(profile);
        if (profile.symbol !== urlTicker) {
          lastAutoFetchedRef.current = profile.symbol;
          routerRef.current.replace(
            `/?ticker=${encodeURIComponent(profile.symbol)}`
          );
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error
            ? err.message
            : `Failed to fetch stock data for "${urlTicker}".`;
        setLookupError(message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingLookup(false);
      });

    return () => {
      controller.abort();
      setLoadingLookup(false);
      if (lastAutoFetchedRef.current === urlTicker) {
        lastAutoFetchedRef.current = null;
      }
    };
  }, [hydrated, urlTicker, fetchStockProfile, upsertStock]);

  const handleLookup = async (rawSymbol: string): Promise<boolean> => {
    const symbol = normalizeTicker(rawSymbol);
    abortPendingRequests();
    setLookupError(null);
    setRefreshError(null);

    // If already saved in localStorage state, jump straight to cached profile (0 API calls)
    const cached = stocksRef.current.find((item) => item.symbol === symbol);
    if (cached) {
      upsertStock(cached);
      router.push(`/?ticker=${encodeURIComponent(cached.symbol)}`);
      return true;
    }

    const controller = new AbortController();
    lookupControllerRef.current = controller;
    setLoadingLookup(true);
    try {
      const profile = await fetchStockProfile(symbol, false, controller.signal);
      if (controller.signal.aborted) return false;
      upsertStock(profile);
      lastAutoFetchedRef.current = profile.symbol;
      router.push(`/?ticker=${encodeURIComponent(profile.symbol)}`);
      return true;
    } catch (err: unknown) {
      if (controller.signal.aborted) return false;
      const message =
        err instanceof Error
          ? err.message
          : `Could not retrieve data for "${symbol}".`;
      setLookupError(message);
      return false;
    } finally {
      if (lookupControllerRef.current === controller) {
        lookupControllerRef.current = null;
        setLoadingLookup(false);
      }
    }
  };

  const handleSelectSavedStock = (symbol: string) => {
    abortPendingRequests();
    setLookupError(null);
    setRefreshError(null);
    router.push(`/?ticker=${encodeURIComponent(symbol)}`);
  };

  const handleNewLookup = () => {
    abortPendingRequests();
    setLookupError(null);
    setRefreshError(null);
    lastAutoFetchedRef.current = null;
    router.push("/");
  };

  const handleRefresh = async () => {
    if (!activeStock || refreshing) return;
    const symbol = activeStock.symbol;
    const controller = new AbortController();
    refreshControllerRef.current = controller;
    setRefreshing(true);
    setRefreshError(null);
    try {
      const fresh = await fetchStockProfile(symbol, true, controller.signal);
      if (controller.signal.aborted) return;
      upsertStock(fresh);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const message =
        err instanceof Error
          ? err.message
          : `Failed to refresh "${symbol}". Showing previously saved data.`;
      setRefreshError(message);
    } finally {
      if (refreshControllerRef.current === controller) {
        refreshControllerRef.current = null;
        setRefreshing(false);
      }
    }
  };

  const handleClearHistory = () => {
    abortPendingRequests();
    setStocks([]);
    stocksRef.current = [];
    saveStoredStocks([]);
    setLookupError(null);
    setRefreshError(null);
    lastAutoFetchedRef.current = null;
    setMobileDrawerOpen(false);
    router.push("/");
  };

  const isProfileStep = Boolean(activeStock);
  const prevIsProfileStepRef = useRef(false);
  const shouldFocusLookupInput = prevIsProfileStepRef.current && !isProfileStep;

  useEffect(() => {
    prevIsProfileStepRef.current = isProfileStep;
  }, [isProfileStep]);

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Compact mobile-only drawer bar (hidden on desktop >= 900px) */}
      <header className={`${styles.mobileBar} px-4 py-2`}>
        <span className={styles.mobileBrand}>Graham Stock Number</span>
        <JsNavItem
          theme={theme === "dark" ? "dark" : "light"}
          size="sm"
          item={{
            label: "Menu",
            icon: "list-ul",
            button: "button",
            notifyCount: stocks.length > 0 ? stocks.length : undefined,
            notifyColor: "blue",
            ariaLabel: `Open sidebar menu (${stocks.length} saved ${stocks.length === 1 ? "stock" : "stocks"})`,
            ariaExpanded: mobileDrawerOpen,
            ariaControls: "mobile-navigation-drawer",
            onClick: () => setMobileDrawerOpen(true),
          }}
        />
      </header>

      <SessionSidebar
        stocks={stocks}
        activeSymbol={activeStock?.symbol ?? null}
        theme={theme}
        mobileOpen={mobileDrawerOpen}
        onCloseMobile={closeMobileDrawer}
        onSelectStock={handleSelectSavedStock}
        onNewLookup={handleNewLookup}
        onClearHistory={handleClearHistory}
        onToggleTheme={toggleTheme}
        onOpenAbout={() => setAboutOpen(true)}
      />

      <div className={styles.mainWrap}>
        <main
          id="main-content"
          className={`${styles.mainInner} pa-4 flex flex-col gap-4`}
        >
          <ol className={`${styles.stepStrip} pa-0 ma-0`} aria-label="Workflow steps">
            <li
              className={`${styles.stepItem} ${
                !isProfileStep ? styles.stepItemActive : styles.stepItemDone
              }`}
              aria-current={!isProfileStep ? "step" : undefined}
            >
              <span className={styles.stepBadge} aria-hidden="true">
                {isProfileStep ? <JsIcon name="check" /> : "1"}
              </span>
              <span>Enter Ticker</span>
            </li>
            <li className={styles.stepSep} aria-hidden="true">
              /
            </li>
            <li
              className={`${styles.stepItem} ${
                isProfileStep ? styles.stepItemActive : ""
              }`}
              aria-current={isProfileStep ? "step" : undefined}
            >
              <span className={styles.stepBadge} aria-hidden="true">
                2
              </span>
              <span>
                Stock Profile{activeStock ? ` (${activeStock.symbol})` : ""}
              </span>
            </li>
          </ol>

          {activeStock ? (
            <StockProfile
              stock={activeStock}
              theme={theme}
              refreshing={refreshing}
              error={refreshError}
              onClearError={() => setRefreshError(null)}
              onRefresh={handleRefresh}
              onNewLookup={handleNewLookup}
            />
          ) : loadingLookup && urlTicker ? (
            <JsPanel as="section" height="auto" scroll={false}>
              <div
                className={`${styles.loadingStatus} pa-6`}
                role="status"
                aria-live="polite"
              >
                <JsIcon name="spinner" spin={true} />
                <span>Loading stock profile for {urlTicker}...</span>
              </div>
            </JsPanel>
          ) : (
            <TickerLookupForm
              theme={theme}
              loading={loadingLookup}
              error={lookupError}
              autoFocus={shouldFocusLookupInput}
              onClearError={() => setLookupError(null)}
              onLookup={handleLookup}
            />
          )}
        </main>
      </div>

      <AboutModal
        open={aboutOpen}
        onOpenChange={setAboutOpen}
        theme={theme}
      />
    </div>
  );
}
