import type { Trend } from "../core/engine.js";
import type { Prediction } from "../core/prediction.js";
import { formatDuration, levelLabel, trendArrow } from "./format.js";

export interface TooltipState {
  level: number;
  trend: Trend;
  prediction: Prediction;
}

export interface TooltipCard {
  header: string;
  rows: { label: string; content: string }[];
  click: string;
}

// Karta podpowiedzi klienta: nagłówek, wiersze etykieta–wartość,
// opis kliknięcia. Odświeżana przez setTooltip(...).update().
export function buildTooltip(state: TooltipState): TooltipCard {
  const rows: { label: string; content: string }[] = [];

  const arrow = trendArrow(state.trend);
  rows.push({
    label: "Zmęczenie",
    content: arrow
      ? `${levelLabel(state.level)} ${arrow}`
      : levelLabel(state.level),
  });

  const p = state.prediction;
  if (p.kind === "rise-motion") {
    rows.push({
      label: `Za ~${p.locToBlock} lokacji (~${formatDuration(p.secToBlock).slice(1)})`,
      content: "całkowicie wycieńczony (9/9)",
    });
  } else if (p.kind === "rise-stationary") {
    rows.push({
      label: `Za ${formatDuration(p.secToBlock)}`,
      content: "całkowicie wycieńczony (9/9)",
    });
  } else if (p.kind === "recovery" && p.secToFull !== null) {
    rows.push({
      label: "W pełni wypoczęty",
      content: `za ${formatDuration(p.secToFull)}`,
    });
  }

  return {
    header: "ArkBieg",
    rows,
    click: "otwiera ustawienia (/arkbieg)",
  };
}
