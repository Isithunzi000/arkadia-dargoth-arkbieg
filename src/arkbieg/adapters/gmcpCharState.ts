// Impulsy zmęczenia z GMCP char.state (dane częściowe scalane —
// brak fatigue w paczce nie zeruje stanu).
export interface CharStateEvents {
  on(event: "gmcp.char.state", listener: (state: unknown) => void): void;
  off(event: "gmcp.char.state", listener: (state: unknown) => void): void;
}

export interface FatigueSink {
  setLevel(level: number): void;
}

export function createGmcpCharStateAdapter(
  events: CharStateEvents,
  sink: FatigueSink,
): () => void {
  const listener = (state: unknown): void => {
    if (state === null || typeof state !== "object") return;
    const fatigue = (state as { fatigue?: unknown }).fatigue;
    if (typeof fatigue !== "number" || !Number.isFinite(fatigue)) return;
    sink.setLevel(fatigue);
  };
  events.on("gmcp.char.state", listener);
  return () => events.off("gmcp.char.state", listener);
}
