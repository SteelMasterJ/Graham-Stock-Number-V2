"use client";

import { useEffect, useRef } from "react";
import {
  JsAccordion,
  JsAlert,
  JsIcon,
  JsNavItem,
  JsPanel,
  JsTable,
  type JsTableRow,
} from "@steelmasterj/js-components-react";
import {
  calculateGrahamValuation,
  formatCurrency,
  formatDividend,
  formatFetchedAt,
  formatMarketCap,
  formatRatio,
  formatSignedPercent,
} from "@/lib/graham";
import type { AppTheme, StockProfileData } from "@/lib/types";
import { PriceComparisonBar } from "./PriceComparisonBar";
import styles from "./StockProfile.module.css";

export interface StockProfileProps {
  stock: StockProfileData;
  theme: AppTheme;
  refreshing: boolean;
  error: string | null;
  onClearError: () => void;
  onRefresh: () => void;
  onNewLookup: () => void;
}

function getVerdictIcon(verdict: ReturnType<typeof calculateGrahamValuation>["verdict"]): string {
  switch (verdict) {
    case "undervalued":
      return "check-circle";
    case "near-fair":
      return "info-circle";
    case "overvalued":
      return "triangle-exclamation";
    default:
      return "info-circle";
  }
}

export function StockProfile({
  stock,
  theme,
  refreshing,
  error,
  onClearError,
  onRefresh,
  onNewLookup,
}: StockProfileProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const valuation = calculateGrahamValuation(stock);

  useEffect(() => {
    headingRef.current?.focus();
  }, [stock.symbol]);

  const tableRows: JsTableRow[] = [
    ["Metric", { label: "Value", align: "r" }, "Notes"],
    [
      "Current Price",
      {
        label: formatCurrency(stock.currentPrice, stock.currency),
        align: "r",
      },
      stock.exchange ? `Latest quote (${stock.exchange})` : "Latest quote",
    ],
    [
      "Graham Number",
      {
        label:
          valuation.grahamNumber !== null
            ? formatCurrency(valuation.grahamNumber, stock.currency)
            : "Not Applicable",
        align: "r",
        theme:
          valuation.verdict === "undervalued"
            ? "green"
            : valuation.verdict === "overvalued"
              ? "yellow"
              : valuation.verdict === "near-fair"
                ? "blue"
                : "muted",
      },
      valuation.grahamNumber !== null
        ? "√(22.5 × Diluted EPS × BVPS)"
        : "Requires positive EPS & BVPS",
    ],
    [
      "Book Value Per Share (BVPS)",
      {
        label: formatCurrency(stock.bookValuePerShare, stock.currency),
        align: "r",
        theme: valuation.isBookValueUnhealthy ? "red" : undefined,
        icon: valuation.isBookValueUnhealthy
          ? "triangle-exclamation"
          : undefined,
      },
      valuation.isBookValueUnhealthy
        ? "Unhealthy: zero, negative, or missing"
        : "Healthy (positive)",
    ],
    [
      "Diluted EPS (TTM)",
      {
        label: formatCurrency(stock.dilutedEpsTtm, stock.currency),
        align: "r",
        theme: valuation.isEpsUnhealthy ? "red" : undefined,
        icon: valuation.isEpsUnhealthy ? "triangle-exclamation" : undefined,
      },
      valuation.isEpsUnhealthy
        ? "Unhealthy: zero, negative, or missing"
        : "Trailing twelve months",
    ],
    [
      "Analyst Target Price",
      {
        label:
          stock.analystTargetPrice !== null
            ? formatCurrency(stock.analystTargetPrice, stock.currency)
            : "None",
        align: "r",
      },
      "Mean analyst consensus",
    ],
    [
      "Annual Dividend Rate",
      {
        label: formatDividend(
          stock.annualDividendRate,
          stock.dividendYieldPct,
          stock.currentPrice,
          stock.currency
        ),
        align: "r",
      },
      "Forward annual rate & yield",
    ],
    [
      "P/E Ratio (TTM)",
      { label: formatRatio(stock.peRatio), align: "r" },
      "Graham defensive cap: 15.00x",
    ],
    [
      "Price-to-Book (P/B)",
      { label: formatRatio(stock.priceToBook), align: "r" },
      "Graham defensive cap: 1.50x",
    ],
    [
      "Market Cap",
      { label: formatMarketCap(stock.marketCap, stock.currency), align: "r" },
      stock.sector || "—",
    ],
  ];

  const upsideColorClass =
    valuation.verdict === "undervalued"
      ? styles.valuationStatValueUndervalued
      : valuation.verdict === "overvalued"
        ? styles.valuationStatValueOvervalued
        : valuation.verdict === "near-fair"
          ? styles.valuationStatValueNearFair
          : "";

  const verdictBannerClass =
    valuation.verdict === "undervalued"
      ? styles.verdictBannerUndervalued
      : valuation.verdict === "near-fair"
        ? styles.verdictBannerNearFair
        : valuation.verdict === "overvalued"
          ? styles.verdictBannerOvervalued
          : styles.verdictBannerNotApplicable;

  return (
    <div className="flex flex-col gap-4">
      {/* Action Bar with Saved Timestamp beside Refresh */}
      <div className={styles.toolbar}>
        <JsNavItem
          theme={theme === "dark" ? "dark" : "light"}
          size="sm"
          item={{
            label: "New Lookup",
            icon: "chevron-left",
            button: "button",
            onClick: onNewLookup,
          }}
        />

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="text-xs text-muted tabular-nums"
            data-testid="fetched-at-timestamp"
          >
            Updated{" "}
            <time dateTime={stock.fetchedAt}>
              {formatFetchedAt(stock.fetchedAt)}
            </time>
          </span>
          <JsNavItem
            theme={theme === "dark" ? "dark" : "light"}
            size="sm"
            disabled={refreshing}
            item={{
              label: refreshing ? "Refreshing..." : "Refresh",
              button: "button",
              wait: refreshing,
              onClick: onRefresh,
            }}
          />
          <JsNavItem
            theme={theme === "dark" ? "dark" : "lightblue"}
            size="sm"
            item={{
              label: "Finviz",
              linkExt: `https://finviz.com/quote.ashx?t=${encodeURIComponent(stock.symbol)}`,
            }}
          />
        </div>
      </div>

      {error && (
        <JsAlert
          type="danger"
          variant="soft"
          theme={theme}
          title="Refresh Error"
          message={error}
          dismissible={true}
          onDismiss={onClearError}
        />
      )}

      {/* Panel 1: Valuation Hero + Visual Price Comparison Bar */}
      <JsPanel as="section" height="auto" scroll={false}>
        <div className="pa-5">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className={styles.tickerTag}>{stock.symbol}</span>
            {stock.exchange && (
              <span className={styles.metaPill}>{stock.exchange}</span>
            )}
            {stock.sector && (
              <span className={styles.metaPill}>{stock.sector}</span>
            )}
            {stock.industry && (
              <span className={styles.metaPill}>{stock.industry}</span>
            )}
          </div>

          <h1
            ref={headingRef}
            tabIndex={-1}
            className={`${styles.companyTitle} mb-4`}
          >
            {stock.companyName}
          </h1>

          <dl className={`${styles.valuationGrid} ma-0 mb-4`}>
            <div className={`${styles.valuationStat} pa-3`}>
              <dt className={`${styles.valuationStatLabel} mb-1`}>
                Current Price
              </dt>
              <dd className={`${styles.valuationStatValue} ma-0 tabular-nums`}>
                {formatCurrency(stock.currentPrice, stock.currency)}
              </dd>
            </div>

            <div
              className={`${styles.valuationStat} ${styles.valuationStatHighlight} pa-3`}
            >
              <dt className={`${styles.valuationStatLabel} mb-1`}>
                Graham Number
              </dt>
              <dd className={`${styles.valuationStatValue} ma-0 tabular-nums`}>
                {valuation.grahamNumber !== null
                  ? formatCurrency(valuation.grahamNumber, stock.currency)
                  : "N/A"}
              </dd>
            </div>

            <div className={`${styles.valuationStat} pa-3`}>
              <dt className={`${styles.valuationStatLabel} mb-1`}>
                Implied Upside / Downside
              </dt>
              <dd
                className={`${styles.valuationStatValue} ma-0 tabular-nums ${upsideColorClass}`}
              >
                {formatSignedPercent(valuation.impliedUpsidePct)}
              </dd>
            </div>
          </dl>

          <div
            className={`${styles.verdictBanner} ${verdictBannerClass} pa-3`}
            role="status"
            aria-live="polite"
          >
            <span className={styles.verdictBannerIcon} aria-hidden="true">
              <JsIcon name={getVerdictIcon(valuation.verdict)} />
            </span>
            <div>
              <div className={styles.verdictBannerTitle}>
                {valuation.verdictLabel}
              </div>
              <div className={styles.verdictBannerDesc}>
                {valuation.verdictSummary}
              </div>
            </div>
          </div>

          <PriceComparisonBar
            currentPrice={stock.currentPrice}
            grahamNumber={valuation.grahamNumber}
            analystTargetPrice={stock.analystTargetPrice}
            currency={stock.currency}
          />
        </div>
      </JsPanel>

      {/* Panel 2: Fundamentals Table + Company Overview */}
      <JsPanel
        as="section"
        title="Fundamentals & Company Overview"
        headingLevel={2}
        height="auto"
        scroll={false}
      >
        <div className="pa-4 flex flex-col gap-4">
          <JsTable
            caption={`${stock.symbol} key valuation metrics`}
            rows={tableRows}
            headerRowCount={1}
            headerColCount={1}
            striped={true}
            hover={true}
            hLines={true}
            dark={theme === "dark"}
            padding="md"
            className="tabular-nums"
          />

          {stock.description && (
            <JsAccordion
              variant="bordered"
              theme={theme}
              headingLevel={3}
              collapsible={true}
              defaultValue="company-overview"
              items={[
                {
                  id: "company-overview",
                  label: `About ${stock.companyName}`,
                  subLabel: stock.industry || stock.sector || undefined,
                  content: stock.description,
                },
              ]}
            />
          )}

          <p className={`${styles.disclaimerNote} ma-0 pt-3`}>
            Not investment advice. Graham Number uses Trailing Twelve Months
            (TTM) Diluted EPS and Book Value Per Share. Always do your own
            research.
          </p>
        </div>
      </JsPanel>
    </div>
  );
}
