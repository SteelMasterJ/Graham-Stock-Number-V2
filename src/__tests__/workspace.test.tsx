import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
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
        screen.getByRole("heading", { level: 1, name: "Johnson & Johnson" })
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

    // Return to Step 1 and verify focus moves to ticker input, then re-enter JNJ -> 0 new API calls
    await user.click(screen.getAllByRole("button", { name: /new lookup/i })[0]);
    const inputAgain = await screen.findByLabelText(/us stock ticker/i);
    expect(inputAgain).toHaveFocus();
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
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/stock?symbol=JNJ&refresh=1",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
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

    // Active view heading is the single h1 inside <main>
    expect(
      screen.getByRole("heading", { level: 1, name: /look up a stock/i })
    ).toBeInTheDocument();

    // Title at the top of the sidebar
    const title = within(sidebar).getByText(/graham stock number/i);
    expect(sidebar).toContainElement(title);

    // Recent stocks cache in the middle
    const recentHeading = screen.getByRole("heading", {
      level: 2,
      name: /recent stocks/i,
    });
    expect(sidebar).toContainElement(recentHeading);

    // Dark/Light and About nav items at the bottom in a group (not a nav landmark)
    const utilitiesGroup = within(sidebar).getByRole("group", {
      name: /application utilities/i,
    });
    const darkButton = within(utilitiesGroup).getByRole("button", {
      name: /switch to dark theme/i,
    });
    const aboutButton = within(utilitiesGroup).getByRole("button", {
      name: /about/i,
    });
    expect(sidebar).toContainElement(darkButton);
    expect(sidebar).toContainElement(aboutButton);
    expect(
      within(sidebar).queryByRole("navigation", {
        name: /application utilities/i,
      })
    ).not.toBeInTheDocument();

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

  it("resets loading state if navigating away while a deep-linked /?ticker= fetch is pending", async () => {
    const user = userEvent.setup();
    let capturedSignal: AbortSignal | undefined;

    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          capturedSignal = init?.signal ?? undefined;
          capturedSignal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );

    currentQuery = "ticker=AAPL";
    render(<GrahamWorkspace />);

    expect(
      await screen.findByText(/loading stock profile for aapl/i)
    ).toBeInTheDocument();

    // Navigate away to Step 1 while AAPL fetch is still pending
    await user.click(
      screen.getByRole("button", { name: /new ticker lookup/i })
    );

    const submitButton = await screen.findByRole("button", {
      name: /analyze stock/i,
    });
    expect(submitButton).toBeEnabled();
    expect(capturedSignal?.aborted).toBe(true);
  });

  it("traps focus inside the mobile drawer and restores focus to the Menu button on Escape", async () => {
    const user = userEvent.setup();
    render(<GrahamWorkspace />);

    const menuButton = screen.getByRole("button", {
      name: /open sidebar menu/i,
    });
    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    expect(menuButton).toHaveAttribute(
      "aria-controls",
      "mobile-navigation-drawer"
    );

    menuButton.focus();
    await user.click(menuButton);

    const drawer = await screen.findByRole("dialog", {
      name: /navigation and recent stocks/i,
    });
    expect(drawer).toHaveAttribute("id", "mobile-navigation-drawer");
    expect(menuButton).toHaveAttribute("aria-expanded", "true");

    const closeButton = within(drawer).getByRole("button", {
      name: /close sidebar menu/i,
    });
    expect(closeButton).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");

    // Shift+Tab from the first focusable wraps to the last focusable inside the drawer
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    const aboutInDrawer = within(drawer).getByRole("button", {
      name: /about/i,
    });
    expect(aboutInDrawer).toHaveFocus();

    // Tab from the last focusable wraps back to the close button
    await user.keyboard("{Tab}");
    expect(closeButton).toHaveFocus();

    // If focus escapes outside the drawer (e.g., body), Tab pulls it back into the drawer
    closeButton.blur();
    expect(document.activeElement).toBe(document.body);
    await user.keyboard("{Tab}");
    expect(closeButton).toHaveFocus();

    // Escape closes the drawer, unlocks body scroll, and restores focus to Menu trigger
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /navigation and recent stocks/i })
      ).not.toBeInTheDocument();
    });
    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    expect(document.body.style.overflow).toBe("");
    expect(menuButton).toHaveFocus();
  });

  it("closes the mobile drawer automatically when viewport widens to >= 900px", async () => {
    const user = userEvent.setup();
    let mediaListener: ((event: MediaQueryListEvent) => void) | null = null;

    const matchMediaMock = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: (
        _type: string,
        listener: (event: MediaQueryListEvent) => void
      ) => {
        mediaListener = listener;
      },
      removeEventListener: () => {
        mediaListener = null;
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    vi.stubGlobal("matchMedia", matchMediaMock);

    try {
      render(<GrahamWorkspace />);

      await user.click(
        screen.getByRole("button", { name: /open sidebar menu/i })
      );
      expect(
        await screen.findByRole("dialog", {
          name: /navigation and recent stocks/i,
        })
      ).toBeInTheDocument();
      expect(document.body.style.overflow).toBe("hidden");

      act(() => {
        mediaListener?.({ matches: true } as MediaQueryListEvent);
      });

      await waitFor(() => {
        expect(
          screen.queryByRole("dialog", {
            name: /navigation and recent stocks/i,
          })
        ).not.toBeInTheDocument();
      });
      expect(document.body.style.overflow).toBe("");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("aborts a pending form-triggered lookup when selecting a saved stock", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      "graham_stock_number_v2_history",
      JSON.stringify([JNJ_STOCK])
    );

    let capturedSignal: AbortSignal | undefined;
    let resolvePending: ((res: Response) => void) | null = null;

    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_input, init) =>
        new Promise<Response>((resolve) => {
          capturedSignal = init?.signal ?? undefined;
          resolvePending = resolve;
        })
    );

    render(<GrahamWorkspace />);

    await user.type(screen.getByLabelText(/us stock ticker/i), "MSFT");
    await user.click(screen.getByRole("button", { name: /analyze stock/i }));

    await waitFor(() => {
      expect(capturedSignal).toBeDefined();
    });

    // Click saved JNJ stock in sidebar before MSFT lookup finishes
    await user.click(screen.getByRole("button", { name: /jnj/i }));

    expect(capturedSignal?.aborted).toBe(true);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Johnson & Johnson" })
    ).toBeInTheDocument();

    // Even if the stale promise settles later, it must not override JNJ or pollute localStorage
    await act(async () => {
      resolvePending?.({
        ok: true,
        status: 200,
        json: async () => ({
          ...JNJ_STOCK,
          symbol: "MSFT",
          companyName: "Microsoft Corp.",
        }),
      } as Response);
    });

    expect(
      screen.getByRole("heading", { level: 1, name: "Johnson & Johnson" })
    ).toBeInTheDocument();
    const stored = JSON.parse(
      window.localStorage.getItem("graham_stock_number_v2_history") || "[]"
    );
    expect(stored.map((s: StockProfileData) => s.symbol)).toEqual(["JNJ"]);
  });

  it("canonicalizes deep-linked symbols like BRK.B to BRK-B and renders the profile", async () => {
    const brkStock: StockProfileData = {
      ...JNJ_STOCK,
      symbol: "BRK-B",
      companyName: "Berkshire Hathaway Inc.",
    };

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => brkStock,
    } as Response);

    currentQuery = "ticker=BRK.B";
    render(<GrahamWorkspace />);

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Berkshire Hathaway Inc.",
      })
    ).toBeInTheDocument();
    expect(currentQuery).toBe("ticker=BRK-B");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("filters malformed localStorage records and caps saved history at 50 stocks", async () => {
    const user = userEvent.setup();
    const validFifty: StockProfileData[] = Array.from({ length: 50 }, (_, i) => ({
      ...JNJ_STOCK,
      symbol: `STK${i}`,
      companyName: `Stock ${i}`,
    }));
    const malformed = [
      { symbol: "BAD1", companyName: "NaN Price", currentPrice: null, currency: "USD", fetchedAt: "2026-12-31T00:00:00.000Z" },
      { symbol: "BAD2", companyName: "Missing Currency", currentPrice: 10, fetchedAt: "2026-12-31T00:00:00.000Z" },
      { symbol: "BAD3", companyName: "Missing FetchedAt", currentPrice: 10, currency: "USD" },
    ];
    window.localStorage.setItem(
      "graham_stock_number_v2_history",
      JSON.stringify([...malformed, ...validFifty])
    );

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => JNJ_STOCK,
    } as Response);

    render(<GrahamWorkspace />);

    await user.type(screen.getByLabelText(/us stock ticker/i), "JNJ");
    await user.click(screen.getByRole("button", { name: /analyze stock/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Johnson & Johnson" })
      ).toBeInTheDocument();
    });

    const stored: StockProfileData[] = JSON.parse(
      window.localStorage.getItem("graham_stock_number_v2_history") || "[]"
    );
    expect(stored).toHaveLength(50);
    expect(stored[0].symbol).toBe("JNJ");
    expect(stored.some((item) => item.symbol.startsWith("BAD"))).toBe(false);
  });

  it("clears saved history and returns to Step 1 when Clear Saved History is clicked", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      "graham_stock_number_v2_history",
      JSON.stringify([JNJ_STOCK])
    );
    currentQuery = "ticker=JNJ";

    render(<GrahamWorkspace />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Johnson & Johnson" })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /clear saved history/i })
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: /look up a stock/i })
    ).toBeInTheDocument();
    expect(
      JSON.parse(
        window.localStorage.getItem("graham_stock_number_v2_history") || "[]"
      )
    ).toEqual([]);
  });

  it("renders a Not Applicable verdict and unhealthy warnings for negative EPS and BVPS", async () => {
    const unhealthyStock: StockProfileData = {
      ...JNJ_STOCK,
      symbol: "LOSS",
      companyName: "Unprofitable Corp.",
      currentPrice: 25,
      bookValuePerShare: -3.5,
      dilutedEpsTtm: -1.25,
      analystTargetPrice: null,
    };
    window.localStorage.setItem(
      "graham_stock_number_v2_history",
      JSON.stringify([unhealthyStock])
    );
    currentQuery = "ticker=LOSS";

    render(<GrahamWorkspace />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Unprofitable Corp." })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/graham number not applicable/i)
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/unhealthy: zero, negative, or missing/i)
    ).toHaveLength(2);
  });
});
