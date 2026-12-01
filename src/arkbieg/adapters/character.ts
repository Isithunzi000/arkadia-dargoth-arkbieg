// Zmiana postaci (w tym wylogowanie) zeruje pamięć operacyjną sesji,
// spójnie z pozostałymi pluginami.
export interface CharacterLike {
  onChange(listener: (name: string | null) => void): () => void;
}

export function createCharacterAdapter(
  character: CharacterLike,
  onCharacterChange: () => void,
): () => void {
  return character.onChange(() => onCharacterChange());
}
