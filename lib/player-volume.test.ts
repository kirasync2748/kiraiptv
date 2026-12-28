import assert from "node:assert/strict";
import test from "node:test";
import { togglePlayerMute } from "./player-volume";

test("speaker toggles mute without changing the selected volume", () => {
  const video = { volume: 0.65, muted: false };
  assert.deepEqual(togglePlayerMute(video, false, 0.65, 0.65), { muted: true, volume: 0.65 });
  assert.equal(video.muted, true);
  assert.deepEqual(togglePlayerMute(video, true, 0.65, 0.65), { muted: false, volume: 0.65 });
  assert.equal(video.muted, false);
});

test("unmuting at zero restores the previous audible volume", () => {
  const video = { volume: 0, muted: true };
  assert.deepEqual(togglePlayerMute(video, true, 0, 0.7), { muted: false, volume: 0.7 });
  assert.deepEqual(video, { volume: 0.7, muted: false });
});

test("unmuting stays usable when a browser rejects volume changes", () => {
  const video = {
    muted: true,
    get volume() {
      return 0;
    },
    set volume(_value: number) {
      throw new Error("Volume controlled by device");
    },
  };
  assert.deepEqual(togglePlayerMute(video, true, 0, 0.7), { muted: false, volume: 0 });
  assert.equal(video.muted, false);
});
