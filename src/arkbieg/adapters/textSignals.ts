import { parsePaceFromLine, type GamePace } from "../core/pace.js";

// Analiza linii tekstu (parsowanie, nie wysyłka).
// Wzorce tekstowe do weryfikacji na żywo; rdzenie są stałe w mechanice gry.
export interface TextTriggers {
  register(
    pattern: RegExp,
    callback: (line: { text: string }) => unknown,
    tag?: string,
  ): unknown;
  removeByTag(tag: string): void;
}

export interface TextSink {
  setGamePace(pace: GamePace): void;
  noteBlockedMove(): void;
  noteSit(): void;
  noteStand(): void;
}

export const TEXT_SIGNALS_TAG = "arkbieg-signals";

const MOVE_RE =
  /^Ruszasz (szybkim biegiem|niespiesznie|marszem|truchtem|biegiem|razno) na [a-z]+\.$/;
const BLOCKED_RE = /, lecz .*zatrzymuja cie\.$/;
const SIT_RE = /^Siadasz\.$/;
const STAND_RE = /^Wstajesz\.$/;

export function createTextSignalsAdapter(
  triggers: TextTriggers,
  sink: TextSink,
): () => void {
  triggers.register(MOVE_RE, (line) => {
    const pace = parsePaceFromLine(line.text);
    if (pace !== null) sink.setGamePace(pace);
  }, TEXT_SIGNALS_TAG);

  triggers.register(BLOCKED_RE, () => sink.noteBlockedMove(), TEXT_SIGNALS_TAG);
  triggers.register(SIT_RE, () => sink.noteSit(), TEXT_SIGNALS_TAG);
  triggers.register(STAND_RE, () => sink.noteStand(), TEXT_SIGNALS_TAG);

  return () => triggers.removeByTag(TEXT_SIGNALS_TAG);
}
