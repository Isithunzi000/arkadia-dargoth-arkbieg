import { clampSettings, DEFAULT_SETTINGS, type ArkBiegSettings } from "./defaults.js";

// Zapis wyłącznie w magazynie postaci klienta (magazyn wspólny pusty,
// bez bezpośredniego localStorage).
export interface KeyValueStoreLike {
  get<T>(key: string, defaultValue: T): T;
  set<T>(key: string, value: T): void;
  remove(key: string): void;
}

export interface PaceStat {
  pace: string;
  medianSeconds: number;
  samples: number;
}

const SETTINGS_KEY = "settings";
const PACE_KEY = "pace";

export class SettingsStore {
  constructor(private readonly character: KeyValueStoreLike) {}

  load(): ArkBiegSettings {
    const raw = this.character.get<unknown>(SETTINGS_KEY, undefined);
    if (raw === undefined) return { ...DEFAULT_SETTINGS };
    return clampSettings(raw);
  }

  save(settings: ArkBiegSettings): void {
    this.character.set(SETTINGS_KEY, clampSettings(settings));
  }

  restoreDefaults(): ArkBiegSettings {
    this.character.remove(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS };
  }

  // Zmierzone tempo kroku — zapisane per postać, używane jako zapas
  // predykcji po przeładowaniu, zanim narosną świeże próbki.
  savePace(stats: PaceStat[]): void {
    this.character.set(PACE_KEY, stats);
  }

  loadPace(): PaceStat[] | null {
    const raw = this.character.get<unknown>(PACE_KEY, undefined);
    if (!Array.isArray(raw)) return null;
    const out: PaceStat[] = [];
    for (const item of raw) {
      if (
        item === null ||
        typeof item !== "object" ||
        typeof (item as PaceStat).pace !== "string" ||
        typeof (item as PaceStat).medianSeconds !== "number" ||
        typeof (item as PaceStat).samples !== "number"
      ) {
        return null;
      }
      out.push(item as PaceStat);
    }
    return out;
  }
}
