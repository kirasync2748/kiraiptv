export type StreamQuality = "1080p" | "720p" | "480p" | "360p" | "SD";

export type StreamStatus = "online" | "degraded" | "offline" | "unknown";

export type ProxyMode = "auto" | "proxy" | "direct";

export type LiveVerifyStatus = "online" | "proxy" | "offline";

export type ChannelHealthStatus = "live" | "probe" | "offline";

export interface StreamSource {
  url: string;
  label: string;
  quality: StreamQuality | string;
  priority: number;
  status: StreamStatus;
  latencyMs?: number | null;
  proxyRecommended?: boolean;
}

export interface Channel {
  id: string;
  name: string;
  callsign: string;
  country: string;
  regions?: string[];
  category: string;
  tags?: string[];
  language: string;
  quality: StreamQuality | string;
  logo?: string;
  featured?: boolean;
  brandColors: [string, string];
  streams: StreamSource[];
}

export interface ChannelCatalog {
  name: string;
  repository: string;
  updatedAt: string;
  lastHealthCheckAt?: string;
  verifiedOnlineStreams?: number;
  totalChannels: number;
  totalStreams: number;
  countries: string[];
  categories: string[];
  channels: Channel[];
}

export interface ChannelFilterCriteria {
  country?: string;
  category?: string;
  quality?: string;
  onlyFavorites?: boolean;
  favoriteIds?: string[];
}

export interface ChannelStats {
  totalChannels: number;
  totalStreams: number;
  hd1080Count: number;
  multiSourceCount: number;
  bangladeshCount: number;
}

export interface ChannelVerificationResult {
  channelId: string;
  name: string;
  country: string;
  category: string;
  logo?: string;
  status: LiveVerifyStatus;
  latencyMs: number | null;
  workingStreamIndex: number;
  workingLabel: string;
  streamCount: number;
}
