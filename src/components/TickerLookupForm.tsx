"use client";

import { useEffect, useState } from "react";
import {
  JsAlert,
  JsForm,
  JsPanel,
  type JsFormSchema,
  type JsFormSubmitEntry,
} from "@steelmasterj/js-components-react";
import { normalizeTicker } from "@/lib/graham";
import type { AppTheme } from "@/lib/types";
import styles from "./TickerLookupForm.module.css";

export interface TickerLookupFormProps {
  theme: AppTheme;
  loading: boolean;
  error: string | null;
  autoFocus?: boolean;
  onClearError: () => void;
  onLookup: (symbol: string) => Promise<boolean>;
}

function createInitialSchema(): JsFormSchema {
  return {
    steps: [],
    items: [
      {
        id: "stock-ticker-input",
        name: "ticker",
        type: "text",
        label: "US Stock Ticker",
        placeholder: "e.g. AAPL, MSFT, BRK-B",
        hint: "Enter a US stock ticker symbol to calculate its Benjamin Graham Number.",
        icon: "search",
        value: "",
        validation: [
          {
            pattern: "^[A-Za-z0-9.\\-^]{1,10}$",
            message:
              "Enter a valid ticker symbol (1–10 letters, numbers, dots, or hyphens).",
          },
        ],
      },
    ],
  };
}

export function TickerLookupForm({
  theme,
  loading,
  error,
  autoFocus = false,
  onClearError,
  onLookup,
}: TickerLookupFormProps) {
  const [schema, setSchema] = useState<JsFormSchema>(createInitialSchema);

  useEffect(() => {
    if (!autoFocus) return;
    const input = document.getElementById("stock-ticker-input");
    if (input instanceof HTMLElement) {
      input.focus();
    }
  }, [autoFocus]);

  const handleSubmit = async (payload: JsFormSubmitEntry[]) => {
    const entry = payload.find((item) => item.name === "ticker");
    const raw = typeof entry?.value === "string" ? entry.value : "";
    const symbol = normalizeTicker(raw);
    if (!symbol) return;

    const succeeded = await onLookup(symbol);
    if (succeeded) {
      setSchema(createInitialSchema());
    }
  };

  return (
    <div className={`${styles.wrap} mx-auto w-full`}>
      <JsPanel
        as="section"
        title="Look Up a Stock"
        headingLevel={1}
        height="auto"
        scroll={false}
      >
        <div className="pa-4 flex flex-col gap-4">
          <p className={`${styles.lead} ma-0`}>
            Enter a ticker symbol to inspect its fundamentals and compare the
            current market price against Benjamin Graham&apos;s defensive value
            formula.
          </p>

          {error && (
            <JsAlert
              type="danger"
              variant="soft"
              theme={theme}
              title="Lookup Error"
              message={error}
              dismissible={true}
              onDismiss={onClearError}
            />
          )}

          <JsForm
            schema={schema}
            onSchemaChange={(nextSchema) => {
              if (error) onClearError();
              setSchema(nextSchema);
            }}
            onSubmit={handleSubmit}
            submitButtonLabel={loading ? "Analyzing..." : "Analyze Stock"}
            resetButton={false}
            submitting={loading}
            theme={theme}
            headingLevel={2}
          />
        </div>
      </JsPanel>
    </div>
  );
}
