// Wspólne środowisko DOM (happy-dom) dla testów UI.
import { Window } from "happy-dom";

const win = new Window();

const g = globalThis as Record<string, unknown>;
g.window = win;
g.document = win.document;
g.HTMLElement = win.HTMLElement;
g.Element = win.Element;
g.Node = win.Node;
g.CustomEvent = win.CustomEvent;

export {};
