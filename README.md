# Graham Stock Number V2

A lightweight, single-page stock valuation app built with **Next.js (App Router)**, **React**, **TypeScript**, **`@steelmasterj/js-components-react`**, and **pure vanilla CSS**.

## Features

- **Benjamin Graham Number Valuation**: Computes $\sqrt{22.5 \times \text{EPS}_{\text{TTM}} \times \text{BVPS}}$ with strict guards against non-positive or missing EPS/BVPS.
- **3-State Verdict & Implied Upside / Downside %**: Classifies stocks as **Undervalued** (`> +5%`), **Near Fair Value** (`±5%`), **Overvalued** (`< -5%`), or **Not Applicable**, paired with a visual **Current Price vs. Graham Number vs. Analyst Target** comparison bar.
- **Clean 2-Step Single-Page Workflow**:
  1. Ultra-minimal `JsForm` to enter a US stock ticker.
  2. Two `JsPanel` views displaying the valuation hero, fundamentals `JsTable`, and collapsible `JsAccordion` company overview.
- **Saved History Sidebar (`localStorage`)**: Persists previously viewed stock profiles (with their fetch date/time and mini verdict badges) across browser sessions so revisiting or re-entering a ticker makes **zero** redundant API calls. Includes a 320px-friendly mobile slide-over drawer.
- **On-Demand Live Refresh**: Displays the saved fetch timestamp beside the **Refresh** button (`?refresh=1`) to pull updated numbers only when you want them.
- **Shareable URLs**: Syncs `/?ticker=SYMBOL` in the URL for shareable profiles and browser Back/Forward navigation.
- **Zero-Config Server API**: Next.js Route Handler (`/api/stock`) powered by `yahoo-finance2` with a 1-hour in-memory cache and `JsAlert` error feedback.
- **Accessible & Themeable**: WCAG 2.1 AA keyboard navigation, `JsModal` About dialog, Light/Dark theme toggle, and pure vanilla CSS (`src/styles/utilities.css` + `src/app/globals.css`).

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Scripts

- `npm run dev` — Start the Next.js development server
- `npm run typecheck` — Run TypeScript typechecking (`tsc --noEmit`)
- `npm test` — Run unit and component tests (`vitest run`)
- `npm run build` — Build the production Next.js app
- `npm start` — Start the production server

> **Disclaimer:** For educational and informational purposes only — not investment advice.
