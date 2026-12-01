import test from "node:test";
import assert from "node:assert/strict";
import { moveChannelId, normalizeChannelOrder, orderChannels } from "./channel-order";

const catalog = ["a", "b", "c", "d"];

test("normalizeChannelOrder keeps the catalog order when nothing is saved", () => {
  assert.deepEqual(normalizeChannelOrder(catalog, null), catalog);
  assert.deepEqual(normalizeChannelOrder(catalog, []), catalog);
});

test("normalizeChannelOrder drops unknown and duplicate ids and appends new channels", () => {
  assert.deepEqual(normalizeChannelOrder(catalog, ["c", "ghost", "a", "c"]), ["c", "a", "b", "d"]);
  assert.deepEqual(normalizeChannelOrder(catalog, ["d"]), ["d", "a", "b", "c"]);
});

test("moveChannelId moves a channel into the target slot", () => {
  assert.deepEqual(moveChannelId(catalog, "d", "a"), ["d", "a", "b", "c"]);
  assert.deepEqual(moveChannelId(catalog, "a", "c"), ["b", "c", "a", "d"]);
  assert.deepEqual(moveChannelId(catalog, "a", "a"), catalog);
  assert.deepEqual(moveChannelId(catalog, "ghost", "a"), catalog);
});

test("orderChannels applies the id order and keeps unlisted channels", () => {
  const channels = catalog.map((id) => ({ id, name: id.toUpperCase() }));
  const ordered = orderChannels(channels, ["d", "b"]);

  assert.deepEqual(
    ordered.map((channel) => channel.id),
    ["d", "b", "a", "c"]
  );
  assert.equal(ordered[0].name, "D");
});
