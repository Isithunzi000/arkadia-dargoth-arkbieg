import type { PluginApi, PluginInfo } from "plugin-api";
import {
  PLUGIN_VERSION,
  PLUGIN_NAME,
  PLUGIN_AUTHOR,
  PLUGIN_DESCRIPTION,
} from "./meta.js";

/**
 * Stały identyfikator pluginu - dane i okna zapisywane pod nim,
 * nie pod adresem. Nie zmieniać między wersjami.
 */
export const stableId = "arkbieg";

export async function init(api: PluginApi): Promise<PluginInfo> {
  return {
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    author: PLUGIN_AUTHOR,
    description: PLUGIN_DESCRIPTION,
  };
}

export async function destroy(): Promise<void> {
  // Etap F: sprzątanie nasłuchów, timerów i triggerów niesprzątanych
  // automatycznie przez klienta.
}
