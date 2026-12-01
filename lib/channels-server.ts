import catalogJson from "@/channels/channels_index.json";
import { deduplicateAndMergeChannels, isExcludedChannel } from "./channel-logic";
import { pickPlaylistStats, statsFromCatalog, type PlaylistStats } from "./playlist-stats";
import type { ChannelCatalog } from "./types";

// The catalog is imported at build time instead of read from disk, so the same
// build runs on Node (Vercel, Docker) and on Cloudflare Workers, which has no
// filesystem. Rebuilding after the collector rewrites the JSON refreshes it.
export function buildCatalog(parsed: ChannelCatalog): ChannelCatalog {
  const cleanChannels = deduplicateAndMergeChannels(
    (parsed.channels ?? []).filter((ch) => !isExcludedChannel(ch.name, ch.category))
  );

  const countries = Array.from(new Set(cleanChannels.map((c) => c.country)));
  const categories = Array.from(new Set(cleanChannels.map((c) => c.category)));

  return {
    ...parsed,
    channels: cleanChannels,
    totalChannels: cleanChannels.length,
    totalStreams: cleanChannels.reduce((sum, c) => sum + c.streams.length, 0),
    countries,
    categories,
  };
}

const catalog = buildCatalog(catalogJson as ChannelCatalog);

export function loadChannelCatalog(): ChannelCatalog {
  return catalog;
}

// The playlist page reports what the project's GitHub repository publishes, so
// its counts and update time follow the latest channel commit rather than
// whenever this build was made.
const GITHUB_CATALOGUE_URL =
  "https://raw.githubusercontent.com/kirasync2748/kiraiptv/main/channels/channels_index.json";
const STATS_CACHE_MS = 30 * 60 * 1000;
const STATS_TIMEOUT_MS = 5000;

// Cached per server instance rather than through Next's data cache, so the
// page stays live on Vercel, a plain Node server and Cloudflare Workers alike.
let cachedStats: { value: PlaylistStats; expiresAt: number } | null = null;

export async function loadPlaylistStats(): Promise<PlaylistStats> {
  const now = Date.now();
  if (cachedStats && cachedStats.expiresAt > now) return cachedStats.value;

  const local = statsFromCatalog(loadChannelCatalog());

  try {
    const response = await fetch(GITHUB_CATALOGUE_URL, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(STATS_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`GitHub catalogue request failed: ${response.status}`);

    const remote = statsFromCatalog(
      buildCatalog((await response.json()) as ChannelCatalog),
      "github"
    );
    const value = pickPlaylistStats(remote, local);
    cachedStats = { value, expiresAt: now + STATS_CACHE_MS };
    return value;
  } catch (error) {
    // GitHub being unreachable must never take the page down.
    console.warn("Playlist stats fell back to the bundled catalogue:", error);
    return local;
  }
}
