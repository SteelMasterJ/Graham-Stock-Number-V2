"use client";

import { formatCurrency } from "@/lib/graham";
import styles from "./PriceComparisonBar.module.css";

export interface PriceComparisonBarProps {
  currentPrice: number;
  grahamNumber: number | null;
  analystTargetPrice: number | null;
  currency: string;
}

interface PricePoint {
  key: "current" | "graham" | "target";
  label: string;
  value: number;
}

export function PriceComparisonBar({
  currentPrice,
  grahamNumber,
  analystTargetPrice,
  currency,
}: PriceComparisonBarProps) {
  const points: PricePoint[] = [
    { key: "current", label: "Current Price", value: currentPrice },
  ];

  if (grahamNumber !== null && Number.isFinite(grahamNumber) && grahamNumber > 0) {
    points.push({ key: "graham", label: "Graham Number", value: grahamNumber });
  }

  if (
    analystTargetPrice !== null &&
    Number.isFinite(analystTargetPrice) &&
    analystTargetPrice > 0
  ) {
    points.push({
      key: "target",
      label: "Analyst Target",
      value: analystTargetPrice,
    });
  }

  // Only render the comparison bar if we have at least one benchmark alongside Current Price
  if (points.length < 2) {
    return null;
  }

  const values = points.map((p) => p.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const span = rawMax - rawMin;
  const pad = span > 0 ? span * 0.15 : rawMax * 0.2 || 10;
  const minBound = Math.max(0, rawMin - pad);
  const maxBound = rawMax + pad;
  const totalRange = maxBound - minBound || 1;

  const toPct = (val: number) =>
    Math.min(96, Math.max(4, ((val - minBound) / totalRange) * 100));

  const currentPct = toPct(currentPrice);
  const grahamPct = grahamNumber !== null ? toPct(grahamNumber) : null;

  const rangeLeft =
    grahamPct !== null ? Math.min(currentPct, grahamPct) : null;
  const rangeWidth =
    grahamPct !== null ? Math.abs(grahamPct - currentPct) : null;

  const srSummary = points
    .map((p) => `${p.label}: ${formatCurrency(p.value, currency)}`)
    .join("; ");

  const markerClassByKey: Record<PricePoint["key"], string> = {
    current: styles.markerCurrent,
    graham: styles.markerGraham,
    target: styles.markerTarget,
  };

  const dotClassByKey: Record<PricePoint["key"], string> = {
    current: styles.dotCurrent,
    graham: styles.dotGraham,
    target: styles.dotTarget,
  };

  return (
    <div className={`${styles.priceBar} pt-4 mt-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold text-muted">
          PRICE BENCHMARK SCALE
        </span>
        <span className="text-xs text-muted tabular-nums">
          {formatCurrency(minBound, currency)} &ndash;{" "}
          {formatCurrency(maxBound, currency)}
        </span>
      </div>

      <p className="sr-only">Price comparison: {srSummary}</p>

      <div className={styles.trackWrap} aria-hidden="true">
        <div className={styles.track}>
          {rangeLeft !== null && rangeWidth !== null && (
            <div
              className={styles.range}
              style={{ left: `${rangeLeft}%`, width: `${rangeWidth}%` }}
            />
          )}

          {points.map((point) => (
            <span
              key={point.key}
              className={`${styles.marker} ${markerClassByKey[point.key]}`}
              style={{ left: `${toPct(point.value)}%` }}
              title={`${point.label}: ${formatCurrency(point.value, currency)}`}
            />
          ))}
        </div>
      </div>

      <ul className={`${styles.legend} pa-0 ma-0 mt-2`}>
        {points.map((point) => (
          <li key={point.key} className={styles.legendItem}>
            <span
              className={`${styles.dot} ${dotClassByKey[point.key]}`}
              aria-hidden="true"
            />
            <span className="text-muted">{point.label}:</span>
            <strong className="tabular-nums">
              {formatCurrency(point.value, currency)}
            </strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
