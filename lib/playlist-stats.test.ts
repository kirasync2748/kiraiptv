import test from "node:test";
import assert from "node:assert/strict";
import { pickPlaylistStats, statsFromCatalog, type PlaylistStats } from "./playlist-stats";
import type { ChannelCatalog } from "./types";

const catalog: ChannelCatalog = {
  name: "KiraIPTV",
  repository: "https://github.com/kirasync2748/kiraiptv",
  updatedAt: "2026-11-27T06:28:36.740021+00:00",
  totalChannels: 282,
  totalStreams: 385,
  countries: ["Bangladesh", "India", "Pakistan", "Turkey"],
  categories: ["News"],
  channels: [],
};

const local = statsFromCatalog(catalog);

function remoteStats(updatedAt: string, totalChannels: number): PlaylistStats {
  return { ...local, updatedAt, totalChannels, source: "github" };
}

test("statsFromCatalog reports the catalogue totals and its source", () => {
  assert.deepEqual(local, {
    totalChannels: 282,
    totalStreams: 385,
    countryCount: 4,
    updatedAt: "2026-11-27T06:28:36.740021+00:00",
    source: "catalog",
  });
});

test("pickPlaylistStats prefers a newer GitHub catalogue", () => {
  const remote = remoteStats("2026-11-28T03:00:00Z", 290);
  assert.equal(pickPlaylistStats(remote, local), remote);
});

test("pickPlaylistStats keeps the build catalogue when GitHub is older", () => {
  const remote = remoteStats("2026-11-26T11:47:01Z", 286);
  assert.equal(pickPlaylistStats(remote, local), local);
});

test("pickPlaylistStats keeps the build catalogue when GitHub's timestamp is unreadable", () => {
  const remote = remoteStats("not-a-date", 286);
  assert.equal(pickPlaylistStats(remote, local), local);
});
