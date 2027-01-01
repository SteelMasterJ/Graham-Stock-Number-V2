"use client";

import { useEffect, useRef } from "react";
import {
  JsIcon,
  JsNavItem,
  JsPanelNav,
  type JsNavItemData,
  type JsNotifyColor,
} from "@steelmasterj/js-components-react";
import {
  calculateGrahamValuation,
  formatCompactPercent,
  formatCurrency,
} from "@/lib/graham";
import type { AppTheme, StockProfileData, ValuationVerdict } from "@/lib/types";
import styles from "./SessionSidebar.module.css";

export interface SessionSidebarProps {
  stocks: StockProfileData[];
  activeSymbol: string | null;
  theme: AppTheme;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectStock: (symbol: string) => void;
  onNewLookup: () => void;
  onClearHistory: () => void;
  onToggleTheme: () => void;
  onOpenAbout: () => void;
}

function MoonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

function getVerdictBadge(
  verdict: ValuationVerdict,
  impliedUpsidePct: number | null
): { label: string; icon: string; color: JsNotifyColor; tip: string } {
  switch (verdict) {
    case "undervalued":
      return {
        label: formatCompactPercent(impliedUpsidePct),
        icon: "check-circle",
        color: "green",
        tip: "Undervalued relative to Graham Number",
      };
    case "near-fair":
      return {
        label: "Fair",
        icon: "info-circle",
        color: "blue",
        tip: "Near fair value (within ±5% of Graham Number)",
      };
    case "overvalued":
      return {
        label: formatCompactPercent(impliedUpsidePct),
        icon: "triangle-exclamation",
        color: "orange",
        tip: "Overvalued relative to Graham Number",
      };
    default:
      return {
        label: "N/A",
        icon: "info-circle",
        color: "grey",
        tip: "Graham Number not applicable",
      };
  }
}

export function SessionSidebar({
  stocks,
  activeSymbol,
  theme,
  mobileOpen,
  onCloseMobile,
  onSelectStock,
  onNewLookup,
  onClearHistory,
  onToggleTheme,
  onOpenAbout,
}: SessionSidebarProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    closeBtnRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseMobile();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const navItems: JsNavItemData[] = stocks.map((stock) => {
    const valuation = calculateGrahamValuation(stock);
    const badge = getVerdictBadge(valuation.verdict, valuation.impliedUpsidePct);

    return {
      id: stock.symbol,
      label: stock.symbol,
      subLabel: `${stock.companyName} · ${formatCurrency(stock.currentPrice, stock.currency)}`,
      button: "button",
      active: activeSymbol === stock.symbol,
      notifyLabel: badge.label,
      notifyIcon: badge.icon,
      notifyColor: badge.color,
      notifyTip: badge.tip,
      onClick: () => {
        onSelectStock(stock.symbol);
        onCloseMobile();
      },
    };
  });

  const renderRecentStocks = () => (
    <div className={`${styles.middle} pa-3`}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>Recent Stocks</h2>
        <span
          className={`${styles.count} tabular-nums`}
          aria-label={`${stocks.length} saved ${stocks.length === 1 ? "stock" : "stocks"}`}
        >
          {stocks.length}
        </span>
      </div>

      <JsNavItem
        theme="blue"
        size="sm"
        block={true}
        item={{
          label: "New Ticker Lookup",
          icon: "search",
          button: "button",
          onClick: () => {
            onNewLookup();
            onCloseMobile();
          },
        }}
      />

      {stocks.length === 0 ? (
        <div className={`${styles.empty} pa-4`}>
          Stocks you look up will appear here so you can switch back to them
          instantly.
        </div>
      ) : (
        <JsPanelNav
          ariaLabel="Previously viewed stocks"
          items={navItems}
          layout="cols-1"
          layoutGap="sm"
          size="sm"
          theme={theme === "dark" ? "dark" : "light"}
          itemUnits="stocks"
        />
      )}

      {stocks.length > 0 && (
        <div className="pt-2">
          <JsNavItem
            theme={theme === "dark" ? "dark-text" : "light-text"}
            size="xs"
            block={true}
            item={{
              label: "Clear Saved History",
              icon: "close",
              button: "button",
              onClick: onClearHistory,
            }}
          />
        </div>
      )}
    </div>
  );

  const renderFooter = (isMobileDrawer: boolean) => (
    <div className={`${styles.footer} pa-3`}>
      <nav className={styles.footerNav} aria-label="Application utilities">
        <JsNavItem
          theme={theme === "dark" ? "dark" : "light"}
          size="sm"
          block={true}
          icon={theme === "light" ? <MoonIcon /> : <SunIcon />}
          item={{
            label: theme === "light" ? "Dark" : "Light",
            button: "button",
            ariaLabel:
              theme === "light"
                ? "Switch to dark theme"
                : "Switch to light theme",
            onClick: onToggleTheme,
          }}
        />

        <JsNavItem
          theme={theme === "dark" ? "dark" : "light"}
          size="sm"
          block={true}
          item={{
            label: "About",
            icon: "info-circle",
            button: "button",
            onClick: () => {
              onOpenAbout();
              if (isMobileDrawer) {
                onCloseMobile();
              }
            },
          }}
        />
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop True Sticky Sidebar */}
      <aside className={styles.sidebar} aria-label="Application sidebar">
        <header className={`${styles.header} pa-4`}>
          <h1 className={styles.brandTitle}>Graham Stock Number</h1>
          <p className={styles.brandSubtitle}>Defensive Value Analysis</p>
        </header>

        {renderRecentStocks()}
        {renderFooter(false)}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer (< 900px) */}
      {mobileOpen && (
        <div
          className={styles.drawerBackdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              onCloseMobile();
            }
          }}
        >
          <aside
            className={styles.drawer}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation and recent stocks"
          >
            <div className={`${styles.header} pa-4`}>
              <div className={styles.brandRow}>
                <div>
                  <div className={styles.brandTitle}>Graham Stock Number</div>
                  <p className={styles.brandSubtitle}>
                    Defensive Value Analysis
                  </p>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  className={styles.drawerClose}
                  aria-label="Close sidebar menu"
                  onClick={onCloseMobile}
                >
                  <JsIcon name="close" />
                </button>
              </div>
            </div>

            {renderRecentStocks()}
            {renderFooter(true)}
          </aside>
        </div>
      )}
    </>
  );
}
