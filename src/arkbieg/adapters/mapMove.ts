// Wejścia na lokacje wyłącznie do pomiaru tempa kroku.
export interface MapMoveEvents {
  on(event: "mapMove", listener: () => void): void;
  off(event: "mapMove", listener: () => void): void;
}

export interface MoveSink {
  noteMove(): void;
}

export function createMapMoveAdapter(
  events: MapMoveEvents,
  sink: MoveSink,
): () => void {
  const listener = (): void => sink.noteMove();
  events.on("mapMove", listener);
  return () => events.off("mapMove", listener);
}
