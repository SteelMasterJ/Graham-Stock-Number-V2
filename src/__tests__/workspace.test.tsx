import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState } from "react";
import type { StockProfileData } from "@/lib/types";

let currentQuery = "";
const listeners = new Set<() => void>();

function setMockUrl(url: string) {
  const qIndex = url.indexOf("?");
  currentQuery = qIndex >= 0 ? url.slice(qIndex + 1) : "";
  listeners.forEach((fn) => fn());
}

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: (url: string) => setMockUrl(url),
    replace: (url: string) => setMockUrl(url),
  }),
  useSearchParams: () => {
    const [, setTick] = useState(0);
    useEffect(() => {
      const listener = () => setTick((t) => t + 1);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }, []);
    return new URLSearchParams(currentQuery);
  },
}));

import { GrahamWorkspace } from "@/components/GrahamWorkspace";

const JNJ_STOCK: StockProfileData = {
  symbol: "JNJ",
  companyName: "Johnson & Johnson",
  exchange: "NYSE",
  currency: "USD",
  sector: "Healthcare",
  industry: "Drug Manufacturers",
  description: "Johnson & Johnson develops healthcare products worldwide.",
  currentPrice: 120,
  bookValuePerShare: 40,
  dilutedEpsTtm: 20, // sqrt(22.5 * 20 * 40) = sqrt(18000) ~= 134.16 (+11.8% -> Undervalued)
  annualDividendRate: 4.96,
  dividendYieldPct: 4.13,
  analystTargetPrice: 165,
  peRatio: 6,
  priceToBook: 3,
  marketCap: 3.8e11,
  fetchedAt: "2026-12-31T20:15:00.000Z",
};

describe("GrahamWorkspace", () => {
  beforeEach(() => {
    currentQuery = "";
    listeners.clear();
    window.localStorage.clear();
    document.documentElement.dataset.theme = "light";
    vi.restoreAllMocks();
  });

  it("looks up a ticker via JsForm, shows StockProfile + timestamp, caches in localStorage, and reuses cache without refetching", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => JNJ_STOCK,
    } as Response);

    render(<GrahamWorkspace />);

    // Step 1 JsForm lookup
    const input = screen.getByLabelText(/us stock ticker/i);
    await user.type(input, "jnj");
    await user.click(screen.getByRole("button", { name: /analyze stock/i }));

    // Step 2 StockProfile renders with verdict, Graham Number, and saved timestamp
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Johnson & Johnson" })
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Undervalued")).toBeInTheDocument();
    expect(screen.getByTestId("fetched-at-timestamp")).toHaveTextContent(
      /Updated/i
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Saved in localStorage
    const stored = JSON.parse(
      window.localStorage.getItem("graham_stock_number_v2_history") || "[]"
    );
    expect(stored).toHaveLength(1);
    expect(stored[0].symbol).toBe("JNJ");

    // Return to Step 1 and re-enter JNJ -> jumps straight to cached profile with 0 new API calls
    await user.click(screen.getAllByRole("button", { name: /new lookup/i })[0]);
    const inputAgain = await screen.findByLabelText(/us stock ticker/i);
    await user.type(inputAgain, "JNJ");
    await user.click(screen.getByRole("button", { name: /analyze stock/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Johnson & Johnson" })
      ).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Explicit Refresh triggers ?refresh=1
    const refreshedStock = {
      ...JNJ_STOCK,
      currentPrice: 122,
      fetchedAt: "2026-12-31T21:00:00.000Z",
    };
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => refreshedStock,
    } as Response);

    await user.click(screen.getByRole("button", { name: /^refresh$/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(fetchMock).toHaveBeenLastCalledWith("/api/stock?symbol=JNJ&refresh=1");
  });

  it("displays lookup errors using JsAlert", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({
        error: 'Stock ticker "ZZZZZ" was not found.',
        code: "NOT_FOUND",
      }),
    } as Response);

    render(<GrahamWorkspace />);

    await user.type(screen.getByLabelText(/us stock ticker/i), "ZZZZZ");
    await user.click(screen.getByRole("button", { name: /analyze stock/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent('Stock ticker "ZZZZZ" was not found.');
  });

  it("opens the About JsModal and toggles Light/Dark theme", async () => {
    const user = userEvent.setup();
    render(<GrahamWorkspace />);

    await user.click(screen.getByRole("button", { name: /about/i }));
    const dialog = await screen.findByRole("dialog", {
      name: /about graham stock number/i,
    });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/current price is more than 5% below/i);

    await user.click(screen.getByRole("button", { name: /^close$/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /about graham stock number/i })
      ).not.toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: /switch to dark theme/i })
    );
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("renders the app title, recent stocks cache, and Dark/About nav items inside the sidebar without a top title bar", () => {
    render(<GrahamWorkspace />);

    const sidebar = screen.getByRole("complementary", {
      name: /application sidebar/i,
    });
    expect(sidebar).toBeInTheDocument();

    // Title at the top of the sidebar
    const title = screen.getByRole("heading", {
      level: 1,
      name: /graham stock number/i,
    });
    expect(sidebar).toContainElement(title);

    // Recent stocks cache in the middle
    const recentHeading = screen.getByRole("heading", {
      level: 2,
      name: /recent stocks/i,
    });
    expect(sidebar).toContainElement(recentHeading);

    // Dark/Light and About nav items at the bottom
    const darkButton = screen.getByRole("button", {
      name: /switch to dark theme/i,
    });
    const aboutButton = screen.getByRole("button", { name: /about/i });
    expect(sidebar).toContainElement(darkButton);
    expect(sidebar).toContainElement(aboutButton);

    // Verify DOM order: title -> recent stocks -> footer utilities
    expect(
      title.compareDocumentPosition(recentHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      recentHeading.compareDocumentPosition(darkButton) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      recentHeading.compareDocumentPosition(aboutButton) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
