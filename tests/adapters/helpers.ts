// Atrapy interfejsów klienta dla testów adapterów.

export function createMockEvents() {
  const listeners = new Map<string, Set<(data: unknown) => void>>();
  return {
    on(event: string, listener: (data: unknown) => void): void {
      let set = listeners.get(event);
      if (!set) listeners.set(event, (set = new Set()));
      set.add(listener);
    },
    off(event: string, listener: (data: unknown) => void): void {
      listeners.get(event)?.delete(listener);
    },
    emit(event: string, data: unknown): void {
      for (const l of [...(listeners.get(event) ?? [])]) l(data);
    },
    listenerCount(event: string): number {
      return listeners.get(event)?.size ?? 0;
    },
  };
}

export type MockEvents = ReturnType<typeof createMockEvents>;

export interface RecordedTrigger {
  pattern: RegExp;
  callback: (line: { text: string }) => void;
  tag?: string;
}

export function createMockTriggers() {
  const registered: RecordedTrigger[] = [];
  const removedTags: string[] = [];
  return {
    registered,
    removedTags: () => [...removedTags],
    register(pattern: RegExp, callback: (line: { text: string }) => void, tag?: string) {
      registered.push({ pattern, callback, tag });
      return { unregister: () => undefined };
    },
    removeByTag(tag: string): void {
      removedTags.push(tag);
    },
    // pomocnik testowy: odpala callbacki wszystkich triggerów pasujących do linii
    fire(text: string): void {
      for (const t of registered) {
        if (t.pattern.test(text)) t.callback({ text });
      }
    },
  };
}

export type MockTriggers = ReturnType<typeof createMockTriggers>;

export function createMockCharacter() {
  let listener: ((name: string | null) => void) | null = null;
  return {
    onChange(l: (name: string | null) => void): () => void {
      listener = l;
      return () => {
        if (listener === l) listener = null;
      };
    },
    change(name: string | null): void {
      listener?.(name);
    },
  };
}

export type MockCharacter = ReturnType<typeof createMockCharacter>;

export function createRecorder<T extends unknown[]>() {
  const calls: T[] = [];
  return {
    calls,
    fn: (...args: T) => {
      calls.push(args);
    },
  };
}
