import { test } from "node:test";
import assert from "node:assert/strict";
import { createCharacterAdapter } from "../../src/arkbieg/adapters/character.js";
import { createMockCharacter, createRecorder } from "./helpers.js";

test("postac: zmiana postaci zeruje stan (pamięć operacyjna)", () => {
  const character = createMockCharacter();
  const recorder = createRecorder<[]>();
  createCharacterAdapter(character, recorder.fn);
  character.change("Rhorin");
  character.change("Astrid");
  assert.equal(recorder.calls.length, 2);
});

test("postac: zmiana na null (wylogowanie) też zeruje", () => {
  const character = createMockCharacter();
  const recorder = createRecorder<[]>();
  createCharacterAdapter(character, recorder.fn);
  character.change(null);
  assert.equal(recorder.calls.length, 1);
});

test("postac: wypisanie odcina listener", () => {
  const character = createMockCharacter();
  const recorder = createRecorder<[]>();
  const unsubscribe = createCharacterAdapter(character, recorder.fn);
  character.change("Rhorin");
  unsubscribe();
  character.change("Astrid");
  assert.equal(recorder.calls.length, 1);
});
