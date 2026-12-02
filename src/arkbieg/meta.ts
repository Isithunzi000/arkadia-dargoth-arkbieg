/**
 * Metadane pluginu ArkBieg - pojedyncze zrodlo prawdy o wersji.
 * PLUGIN_VERSION musi byc rowne plugin.json metadata.version i nazwie
 * zipa w releases/ (kontrola: tests/version.test.mjs).
 * PLUGIN_BUILD_DATE nadpisuje skrypt skladania wydania.
 * Opis zgodny z decyzja dokumentacyjna (forma "Wspomagania",
 * diakrytyki wyswietlane w kliencie sa bezpieczne - docs/07).
 */

export const PLUGIN_VERSION = "1.0.11";
export const PLUGIN_BUILD_DATE = "02-12-2026";

export const PLUGIN_NAME = "ArkBieg";
export const PLUGIN_AUTHOR = "Isithunzi000";
export const PLUGIN_DESCRIPTION =
  "Adaptacyjny System Wspomagania Biegu — pełna zgodność z regulaminem gry (alias /arkbieg).";
