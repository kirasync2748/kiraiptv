import assert from "node:assert/strict";
import test from "node:test";
import { playerGestureLevel, playerGesturePoint } from "./player-gestures";

test("a rotated portrait screen keeps gesture sides and vertical motion aligned to the picture", () => {
  const bounds = { left: 10, right: 330, top: 20, width: 320, height: 640 };
  const left = playerGesturePoint(170, 180, bounds, true);
  const right = playerGesturePoint(170, 500, bounds, true);
  const movedUp = playerGesturePoint(250, 180, bounds, true);

  assert.deepEqual(left, { x: 0.25, y: 0.5 });
  assert.deepEqual(right, { x: 0.75, y: 0.5 });
  assert.equal(playerGestureLevel(0.5, left.y, movedUp.y), 0.88);
});

test("landscape gestures respect player offsets and clamp levels at the ends", () => {
  const bounds = { left: 10, right: 650, top: 20, width: 640, height: 320 };
  const start = playerGesturePoint(490, 180, bounds, false);
  const top = playerGesturePoint(490, 20, bounds, false);
  const bottom = playerGesturePoint(490, 340, bounds, false);

  assert.deepEqual(start, { x: 0.75, y: 0.5 });
  assert.equal(playerGestureLevel(0.8, start.y, top.y), 1);
  assert.equal(playerGestureLevel(0.2, start.y, bottom.y), 0);
});
