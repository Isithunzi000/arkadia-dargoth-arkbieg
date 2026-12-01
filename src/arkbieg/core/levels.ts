// Skala zmęczenia 0-9 z nazwami w mianowniku (etykiety UI).
export const LEVEL_NAMES: readonly string[] = [
  "w pełni wypoczęty",
  "wypoczęty",
  "trochę zmęczony",
  "zmęczony",
  "bardzo zmęczony",
  "nieco wyczerpany",
  "wyczerpany",
  "bardzo wyczerpany",
  "wycieńczony",
  "całkowicie wycieńczony",
];

// Warianty ASCII — komunikaty serwera przychodzą bez polskich znaków.
export const LEVEL_NAMES_ASCII: readonly string[] = [
  "w pelni wypoczety",
  "wypoczety",
  "troche zmeczony",
  "zmeczony",
  "bardzo zmeczony",
  "nieco wyczerpany",
  "wyczerpany",
  "bardzo wyczerpany",
  "wycienczony",
  "calkowicie wycienczony",
];

// Mapa wyłącznie potwierdzonych komunikatów serwera (exact match, bez zgadywania).
// Uwaga: "bardzo zmeczony" celowo nie jest mapowane — występuje tylko w dłuższych
// komunikatach i nie jest samodzielnym stanem GMCP.
const ASCII_TO_LEVEL: ReadonlyMap<string, number> = new Map([
  ["w pelni wypoczety", 0],
  ["wypoczety", 1],
  ["troche zmeczony", 2],
  ["zmeczony", 3],
  ["nieco wyczerpany", 5],
  ["nieco wyczerpany", 5],
  ["wyczerpany", 6],
  ["bardzo wyczerpany", 7],
  ["wycienczony", 8],
  ["calkowicie wycienczony", 9],
]);

export function levelName(level: number): string {
  const idx = Math.min(9, Math.max(0, Math.round(level)));
  return LEVEL_NAMES[idx];
}

export function levelFromAscii(ascii: string): number | null {
  return ASCII_TO_LEVEL.get(ascii) ?? null;
}

export type TrendBand = "ok" | "warn" | "danger";

export function trendBand(level: number): TrendBand {
  if (level <= 3) return "ok";
  if (level <= 6) return "warn";
  return "danger";
}
