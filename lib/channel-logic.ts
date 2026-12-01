import type {
  Channel,
  ChannelFilterCriteria,
  ChannelHealthStatus,
  ChannelStats,
  ChannelVerificationResult,
  ProxyMode,
  StreamSource,
} from "./types";

const EXCLUDED_ISLAMIC_KEYWORDS = [
  "islam",
  "islamic",
  "quran",
  "quraan",
  "madani",
  "makkah",
  "mecca",
  "madina",
  "medina",
  "peace tv",
  "peacetv",
  "iqra",
  "qtv",
  "huda",
  "paigham",
  "ahlebait",
  "azhari",
  "deen",
  "islami",
  "religious",
  "sunnah",
  "hadith",
  "tablig",
  "haq tv",
  "diyanet",
  "semerkand",
  "sat 7",
  "vav tv",
  "calvary",
  "hope channel",
  "gospel",
  "jesus",
] as const;

export function shouldStartWithProxy(streamUrl: string, pageProtocol: string): boolean {
  if (!streamUrl) return false;
  return pageProtocol === "https:" && streamUrl.startsWith("http://");
}

const CORS_PROXY_HOST_PATTERNS = [/(^|\.)jmp2\.uk$/i, /(^|\.)pluto\.tv$/i, /dai\.google\.com$/i];

export function shouldPreferProxy(
  streamUrl: string,
  pageProtocol: string,
  proxyMode: ProxyMode,
  proxyRecommended?: boolean
): boolean {
  if (!streamUrl || !streamUrl.startsWith("http")) return false;
  if (proxyMode === "proxy") return true;
  if (proxyMode === "direct") return false;
  try {
    const host = new URL(streamUrl).hostname;
    if (CORS_PROXY_HOST_PATTERNS.some((re) => re.test(host))) {
      return true;
    }
  } catch {
    // Ignore malformed URLs
  }
  return Boolean(proxyRecommended) || shouldStartWithProxy(streamUrl, pageProtocol);
}

export function resolveStreamPlaybackUrl(streamUrl: string, useProxy: boolean): string {
  if (!streamUrl) return "";
  if (useProxy && streamUrl.startsWith("http")) {
    return `/api/stream-proxy?url=${encodeURIComponent(streamUrl)}`;
  }
  return streamUrl;
}

const QUALITY_RANK: Record<string, number> = {
  "1080p": 4,
  "720p": 3,
  "480p": 2,
  "360p": 1,
  SD: 0,
};

export function isExcludedChannel(name: string, categoryOrGroup = ""): boolean {
  const haystack = `${name} ${categoryOrGroup}`.toLowerCase();
  return EXCLUDED_ISLAMIC_KEYWORDS.some((kw) => haystack.includes(kw));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Grouping key for a channel name — never an id.
 *
 * A regional duplicate of the same broadcast has to fold into one card, so the
 * key ignores the country qualifier ("RTV (Bangladesh)" / "RTV"), word spacing
 * ("Bangla Vision" / "Banglavision") and the usual quality words. A qualifier
 * that names a different country ("Channel S (United Kingdom)" on a Bangladesh
 * entry) is kept, so genuinely separate feeds stay separate.
 */
function canonicalChannelSlug(name: string, country = ""): string {
  let text = name.toLowerCase();
  if (country) {
    const qualifier = escapeRegExp(country.toLowerCase());
    text = text
      .replace(new RegExp(`\\s*\\(\\s*${qualifier}\\s*\\)`, "g"), " ")
      .replace(new RegExp(`\\s*[-–—]\\s*${qualifier}\\s*$`, "g"), " ");
  }
  const slug = text
    .replace(/\b(hd|fhd|sd|1080p|720p|480p|live|tv)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "");
  return slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "") || name.trim().toLowerCase();
}

function sortStreamSources(streams: StreamSource[]): StreamSource[] {
  return [...streams].sort((a, b) => {
    const statusOrder = (s: StreamSource["status"]) =>
      s === "online" ? 0 : s === "unknown" ? 1 : s === "degraded" ? 2 : 3;

    const statusDiff = statusOrder(a.status) - statusOrder(b.status);
    if (statusDiff !== 0) return statusDiff;

    const qDiff = (QUALITY_RANK[b.quality] ?? 0) - (QUALITY_RANK[a.quality] ?? 0);
    if (qDiff !== 0) return qDiff;

    return (a.priority ?? 99) - (b.priority ?? 99);
  });
}

export function deduplicateAndMergeChannels(channels: Channel[]): Channel[] {
  const bySlug = new Map<string, Channel>();

  for (const ch of channels) {
    if (isExcludedChannel(ch.name, ch.category)) continue;

    const slug = canonicalChannelSlug(ch.name, ch.country);
    const existing = bySlug.get(slug);

    if (!existing) {
      const sorted = sortStreamSources(ch.streams);
      bySlug.set(slug, {
        ...ch,
        streams: sorted,
        quality: sorted[0]?.quality ?? ch.quality,
      });
      continue;
    }

    const seenUrls = new Set(existing.streams.map((s) => s.url));
    const mergedStreams = [...existing.streams];
    for (const s of ch.streams) {
      if (!seenUrls.has(s.url)) {
        seenUrls.add(s.url);
        mergedStreams.push(s);
      }
    }
    const sorted = sortStreamSources(mergedStreams);
    existing.streams = sorted;
    existing.quality = sorted[0]?.quality ?? existing.quality;
  }

  return Array.from(bySlug.values());
}

/**
 * Deterministic multi-link automatic failover selector.
 * Picks the highest-priority stream index that has not failed yet.
 */
export function getNextStreamIndex(
  streams: StreamSource[],
  currentIndex: number,
  failedIndices: ReadonlySet<number>
): number | null {
  if (!streams.length) return null;

  for (let offset = 1; offset <= streams.length; offset++) {
    const candidate = (currentIndex + offset) % streams.length;
    if (!failedIndices.has(candidate) && candidate !== currentIndex) {
      return candidate;
    }
  }
  return null;
}

const SPORTS_TAG_SET = new Set(["sports", "football", "cricket", "f1 & moto", "more sports"]);

function channelMatchesCategory(ch: Channel, category: string, broadMatch = false): boolean {
  const target = category.toLowerCase();
  const candidates = [ch.category, ...(ch.tags ?? [])].map((t) => t.toLowerCase());
  if (candidates.includes(target)) return true;

  if (broadMatch) {
    if (target === "movies" && candidates.includes("movies hindi")) return true;
    if (
      target === "music" &&
      (candidates.includes("songs") || candidates.includes("songs hindi"))
    ) {
      return true;
    }
    if (target === "drama" && candidates.includes("drama west bengal")) return true;
  }
  return false;
}

export function filterChannels(channels: Channel[], criteria: ChannelFilterCriteria): Channel[] {
  const country = criteria.country && criteria.country !== "All" ? criteria.country : null;
  const category = criteria.category && criteria.category !== "All" ? criteria.category : null;
  const quality = criteria.quality && criteria.quality !== "All" ? criteria.quality : null;
  const favSet = new Set(criteria.favoriteIds ?? []);

  return channels.filter((ch) => {
    if (isExcludedChannel(ch.name, ch.category)) return false;
    if (criteria.onlyFavorites && !favSet.has(ch.id)) return false;

    if (country === "Sports") {
      const isSportsChannel =
        ch.country === "Sports" ||
        SPORTS_TAG_SET.has(ch.category.toLowerCase()) ||
        (ch.tags ?? []).some((t) => SPORTS_TAG_SET.has(t.toLowerCase()));
      if (!isSportsChannel) return false;
      if (category && !channelMatchesCategory(ch, category)) return false;
    } else if (country === "Bangladesh" && category === "Music") {
      const isBdMusic =
        (ch.country === "Bangladesh" && channelMatchesCategory(ch, "Music")) ||
        (ch.language.toLowerCase() === "bengali" && channelMatchesCategory(ch, "Music"));
      if (!isBdMusic) return false;
    } else {
      if (country) {
        const regions = [ch.country, ...(ch.regions ?? [])].map((r) => r.toLowerCase());
        if (!regions.includes(country.toLowerCase())) return false;
      }
      if (category && !channelMatchesCategory(ch, category, !country)) return false;
    }

    if (quality && ch.quality.toLowerCase() !== quality.toLowerCase()) return false;

    return true;
  });
}

export function getChannelStats(channels: Channel[]): ChannelStats {
  return {
    totalChannels: channels.length,
    totalStreams: channels.reduce((acc, c) => acc + c.streams.length, 0),
    hd1080Count: channels.filter((c) => c.quality === "1080p").length,
    multiSourceCount: channels.filter((c) => c.streams.length > 1).length,
    bangladeshCount: channels.filter((c) => c.country === "Bangladesh").length,
  };
}

export function getChannelHealthStatus(
  channel: Channel,
  verifyResult?: ChannelVerificationResult,
  isVerifying = false
): ChannelHealthStatus {
  if (verifyResult) {
    if (verifyResult.status === "offline") return "offline";
    if (verifyResult.status === "proxy") return "probe";
    // A later mirror answering first means at least one earlier mirror is dead.
    if (verifyResult.streamCount > 1 && verifyResult.workingStreamIndex > 0) return "probe";
    return "live";
  }

  if (isVerifying) {
    return "probe";
  }

  if (!channel.streams.length) return "offline";

  const onlineCount = channel.streams.filter((s) => s.status === "online").length;
  const offlineCount = channel.streams.filter((s) => s.status === "offline").length;

  if (onlineCount === 0) {
    const hasUnknown = channel.streams.some((s) => s.status !== "offline");
    return hasUnknown ? "probe" : "offline";
  }

  // Some mirrors answer while others are known dead: partly online.
  if (offlineCount > 0) return "probe";

  const primary = channel.streams[0];
  if (primary.proxyRecommended || primary.status === "degraded") return "probe";

  return "live";
}
