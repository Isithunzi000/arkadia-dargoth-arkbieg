import type { Trend } from "../core/engine.js";
import type { Prediction } from "../core/prediction.js";
import type { GamePace } from "../core/pace.js";
import { formatDuration, levelLabel, trendArrow } from "./format.js";

export interface TooltipState {
  level: number;
  trend: Trend;
  paceName: GamePace | null;
  prediction: Prediction;
}

export interface TooltipCard {
  header: string;
  rows: { label: string; content: string }[];
  click: string;
}

// Formy podstawowe nazw temp — komunikat gry podaje narzędnik,
// karta pokazuje fakt w mianowniku.
const PACE_NOUNS: Record<GamePace, string> = {
  niespiesznie: "niespieszny krok",
  marszem: "marsz",
  truchtem: "trucht",
  biegiem: "bieg",
  "szybkim biegiem": "szybki bieg",
  razno: "razno",
};

export function paceNoun(pace: GamePace): string {
  return PACE_NOUNS[pace];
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

  if (state.paceName !== null) {
    rows.push({ label: "Tempo gry", content: paceNoun(state.paceName) });
  }

  const p = state.prediction;
  if (p.kind === "rise-motion") {
    rows.push({
      label: `Za ~${p.horizonLoc} lokacji (~${formatDuration(p.horizonSec).slice(1)})`,
      content: levelLabel(p.horizonLevel),
    });
    // wiersz blokady tylko gdy w rozsądnym zasięgu (2× horyzont);
    // odległa blokada to szum pomiarowy, nie informacja
    if (p.locToBlock > p.horizonLoc && p.locToBlock <= p.horizonLoc * 2) {
      rows.push({
        label: `Za ~${p.locToBlock} lokacji (~${formatDuration(p.secToBlock).slice(1)})`,
        content: "całkowicie wycieńczony (9/9)",
      });
    }
  } else if (p.kind === "rise-stationary") {
    rows.push({
      label: `Za ${formatDuration(p.secToNext)}`,
      content: levelLabel(p.nextLevel),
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
