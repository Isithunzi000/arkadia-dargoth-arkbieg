// Autorytet o lokacji z GMCP — rozlicza zablokowane próby ruchu.
export interface RoomInfoEvents {
  on(event: "gmcp.room.info", listener: (info: unknown) => void): void;
  off(event: "gmcp.room.info", listener: (info: unknown) => void): void;
}

export interface RoomInfoSink {
  noteRoomInfo(info: unknown): void;
}

export function createRoomInfoAdapter(
  events: RoomInfoEvents,
  sink: RoomInfoSink,
): () => void {
  const listener = (info: unknown): void => sink.noteRoomInfo(info);
  events.on("gmcp.room.info", listener);
  return () => events.off("gmcp.room.info", listener);
}
