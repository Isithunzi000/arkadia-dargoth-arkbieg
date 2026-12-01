// Analiza linii tekstu (parsowanie, nie wysyłka).
// Pozostały wyłącznie sygnały stanu, których nie niesie GMCP;
// tempo kroku mierzy mapMove, blokady rozlicza gmcp.room.info.
export interface TextTriggers {
  register(
    pattern: RegExp,
    callback: (line: { text: string }) => unknown,
    tag?: string,
  ): unknown;
  removeByTag(tag: string): void;
}

export interface TextSink {
  noteSit(): void;
  noteStand(): void;
}

export const TEXT_SIGNALS_TAG = "arkbieg-signals";

const SIT_RE = /^Siadasz\.$/;
const STAND_RE = /^Wstajesz\.$/;

export function createTextSignalsAdapter(
  triggers: TextTriggers,
  sink: TextSink,
): () => void {
  triggers.register(SIT_RE, () => sink.noteSit(), TEXT_SIGNALS_TAG);
  triggers.register(STAND_RE, () => sink.noteStand(), TEXT_SIGNALS_TAG);

  return () => triggers.removeByTag(TEXT_SIGNALS_TAG);
}
