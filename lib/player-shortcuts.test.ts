import assert from "node:assert/strict";
import test from "node:test";
import { playerShortcut } from "./player-shortcuts";
import type { ShortcutContext } from "./player-shortcuts";

const page: ShortcutContext = {
  inPlayer: false,
  editable: false,
  menu: false,
  button: false,
  link: false,
  otherDialog: false,
  fallbackFullscreen: false,
  modified: false,
  repeat: false,
};

test("player arrows change channels and volume without taking over directory or page arrows", () => {
  assert.equal(playerShortcut("ArrowRight", page), null);
  assert.equal(playerShortcut("ArrowLeft", { ...page, button: true }), null);
  assert.equal(playerShortcut("ArrowRight", { ...page, inPlayer: true }), "next");
  assert.equal(playerShortcut("ArrowLeft", { ...page, inPlayer: true }), "previous");
  assert.equal(playerShortcut("ArrowUp", { ...page, inPlayer: true }), "volumeUp");
  assert.equal(playerShortcut("ArrowDown", { ...page, inPlayer: true }), "volumeDown");
  assert.equal(playerShortcut("ArrowRight", { ...page, inPlayer: true, repeat: true }), null);
  assert.equal(playerShortcut("ArrowUp", { ...page, inPlayer: true, repeat: true }), "volumeUp");
});

test("shortcuts respect inputs, menus, dialogs, modifiers, and button activation", () => {
  assert.equal(playerShortcut(" ", { ...page, inPlayer: true, button: true }), null);
  assert.equal(playerShortcut("f", { ...page, inPlayer: true, button: true }), "fullscreen");
  assert.equal(playerShortcut("f", { ...page, button: true }), null);
  assert.equal(playerShortcut("m", { ...page, editable: true }), null);
  assert.equal(playerShortcut("ArrowDown", { ...page, inPlayer: true, menu: true }), null);
  assert.equal(playerShortcut("k", { ...page, otherDialog: true }), null);
  assert.equal(playerShortcut("f", { ...page, modified: true }), null);
  assert.equal(playerShortcut("Escape", { ...page, fallbackFullscreen: true }), "exit");
  assert.equal(playerShortcut("Escape", page), null);
});
