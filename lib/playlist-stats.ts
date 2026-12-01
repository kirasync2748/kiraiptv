import type { ChannelCatalog } from "./types";

// The numbers advertised on the playlist page. They are published by the
// project's GitHub catalogue, with the build's own catalogue as the fallback.
export type PlaylistStatsSource = "github" | "catalog";

export interface PlaylistStats {
  totalChannels: number;
  totalStreams: number;
  countryCount: number;
  updatedAt: string;
  source: PlaylistStatsSource;
}

export function statsFromCatalog(
  catalog: ChannelCatalog,
  source: PlaylistStatsSource = "catalog"
): PlaylistStats {
  return {
    totalChannels: catalog.totalChannels,
    totalStreams: catalog.totalStreams,
    countryCount: catalog.countries.length,
    updatedAt: catalog.updatedAt,
    source,
  };
}

// GitHub is the public source of truth, but a deployment can lag the published
// catalogue (and a refresh can be mid-flight). Keep whichever copy is newer so
// the page never advertises a catalogue older than the build it is running.
export function pickPlaylistStats(remote: PlaylistStats, local: PlaylistStats): PlaylistStats {
  const remoteTime = Date.parse(remote.updatedAt);
  if (!Number.isFinite(remoteTime)) return local;
  const localTime = Date.parse(local.updatedAt);
  if (Number.isFinite(localTime) && remoteTime < localTime) return local;
  return remote;
}
