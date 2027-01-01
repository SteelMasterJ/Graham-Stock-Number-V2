"use client";

import { JsModal, JsNavItem } from "@steelmasterj/js-components-react";
import type { AppTheme } from "@/lib/types";
import styles from "./AboutModal.module.css";

export interface AboutModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  theme: AppTheme;
}

export function AboutModal({ open, onOpenChange, theme }: AboutModalProps) {
  return (
    <JsModal
      open={open}
      onOpenChange={onOpenChange}
      title="About Graham Stock Number"
      headingLevel={2}
      size="md"
      footer={({ close }) => (
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <JsNavItem
            theme={theme === "dark" ? "dark" : "lightblue"}
            size="sm"
            item={{
              label: "Investopedia: Graham Number",
              linkExt: "https://www.investopedia.com/terms/g/graham-number.asp",
            }}
          />
          <JsNavItem
            theme="blue"
            size="sm"
            item={{
              label: "Close",
              button: "button",
              onClick: close,
            }}
          />
        </div>
      )}
    >
      <div className="flex flex-col gap-4">
        <p className="ma-0">
          Created by Benjamin Graham — the father of value investing — the{" "}
          <strong>Graham Number</strong> estimates the maximum fair price a
          defensive investor should consider paying for a stock based on its
          earnings per share and book value per share.
        </p>

        <div
          className={`${styles.formulaBox} pa-3`}
          role="group"
          aria-label="Graham Number formula"
        >
          Graham Number = &radic;(22.5 &times; EPS<sub>TTM</sub> &times; BVPS)
        </div>

        <div>
          <h3 className="ma-0 mb-2 text-sm font-semibold">How to Use</h3>
          <ol className={`${styles.aboutList} ma-0 text-sm`}>
            <li>
              Enter any US stock ticker (such as <strong>AAPL</strong>,{" "}
              <strong>MSFT</strong>, or <strong>BRK-B</strong>) and select{" "}
              <strong>Analyze Stock</strong>.
            </li>
            <li>
              Compare the stock&apos;s <strong>Current Price</strong> against
              its <strong>Graham Number</strong>:
              <ul className="mt-1 pl-4">
                <li>
                  <strong>Undervalued:</strong> Current price is more than 5%{" "}
                  <em>below</em> the Graham Number (positive implied upside).
                </li>
                <li>
                  <strong>Near Fair Value:</strong> Current price is within
                  &plusmn;5% of the Graham Number.
                </li>
                <li>
                  <strong>Overvalued:</strong> Current price is more than 5%{" "}
                  <em>above</em> the Graham Number.
                </li>
              </ul>
            </li>
            <li>
              Metrics highlighted in red indicate zero or negative EPS or Book
              Value Per Share. Because both values must be positive for the
              formula to be meaningful, the Graham Number displays as{" "}
              <strong>Not Applicable</strong> in those cases.
            </li>
            <li>
              Previously viewed profiles are saved locally in your browser so
              you can revisit them instantly from the sidebar without making
              extra API calls. Use <strong>Refresh</strong> on a profile
              whenever you want updated live numbers.
            </li>
          </ol>
        </div>

        <p className="ma-0 text-xs text-muted">
          <strong>Note on Earnings Data:</strong> Benjamin Graham originally
          recommended evaluating at least 3 years of average EPS. This app uses
          Trailing Twelve Months (TTM) Diluted EPS from current market reports.
        </p>

        <p className={`${styles.disclaimerNote} ma-0 pt-3`}>
          Disclaimer: This application is for educational and informational
          purposes only and is not investment advice. Never rely on a single
          metric when making purchasing decisions — always perform your own
          research and invest at your own risk.
        </p>
      </div>
    </JsModal>
  );
}
