import test from "node:test";
import assert from "node:assert/strict";
import {
  deduplicateAndMergeChannels,
  filterChannels,
  getChannelHealthStatus,
  getNextStreamIndex,
  isExcludedChannel,
  resolveStreamPlaybackUrl,
  shouldPreferProxy,
  shouldStartWithProxy,
} from "./channel-logic";
import type { Channel } from "./types";

const sampleChannels: Channel[] = [
  {
    id: "jamuna-tv",
    name: "Jamuna TV",
    callsign: "JAMUN",
    country: "Bangladesh",
    category: "News",
    tags: ["News"],
    language: "Bengali",
    quality: "1080p",
    logo: "/logos/jamuna-tv.png",
    brandColors: ["#C8102E", "#1A0509"],
    streams: [
      {
        url: "https://example.com/jamuna-1080.m3u8",
        label: "Primary 1080p",
        quality: "1080p",
        priority: 1,
        status: "online",
      },
      {
        url: "https://example.com/jamuna-720.m3u8",
        label: "Backup 720p",
        quality: "720p",
        priority: 2,
        status: "unknown",
      },
      {
        url: "https://example.com/jamuna-480.m3u8",
        label: "Mirror 480p",
        quality: "480p",
        priority: 3,
        status: "unknown",
      },
    ],
  },
  {
    id: "hum-tv",
    name: "Hum TV",
    callsign: "HUM",
    country: "Pakistan",
    category: "Drama",
    tags: ["Drama"],
    language: "Urdu",
    quality: "1080p",
    brandColors: ["#7C3AED", "#18092E"],
    streams: [
      {
        url: "https://example.com/hum-1080.m3u8",
        label: "Primary 1080p",
        quality: "1080p",
        priority: 1,
        status: "unknown",
      },
    ],
  },
  {
    id: "star-jalsha",
    name: "Star Jalsha",
    callsign: "JAL",
    country: "India",
    category: "Drama West Bengal",
    tags: ["Drama West Bengal", "Star Channels"],
    language: "Bengali",
    quality: "1080p",
    brandColors: ["#E11D48", "#2B0611"],
    streams: [
      {
        url: "https://example.com/jalsha-1080.m3u8",
        label: "Primary 1080p",
        quality: "1080p",
        priority: 1,
        status: "unknown",
      },
    ],
  },
  {
    id: "star-sports-1",
    name: "Star Sports 1",
    callsign: "SS1",
    country: "India",
    category: "Sports",
    tags: ["Sports", "Star Channels", "Cricket", "Football"],
    language: "English",
    quality: "1080p",
    brandColors: ["#1D4ED8", "#071436"],
    streams: [
      {
        url: "https://example.com/ss1.m3u8",
        label: "Primary 1080p",
        quality: "1080p",
        priority: 1,
        status: "online",
      },
    ],
  },
  {
    id: "sangeet-bangla",
    name: "Sangeet Bangla",
    callsign: "SNGT",
    country: "India",
    category: "Music",
    tags: ["Music", "Drama West Bengal"],
    language: "Bengali",
    quality: "720p",
    brandColors: ["#DB2777", "#240615"],
    streams: [
      {
        url: "https://example.com/sangeet.m3u8",
        label: "Primary 720p",
        quality: "720p",
        priority: 1,
        status: "online",
      },
    ],
  },
  {
    id: "sky-sport-f1",
    name: "Sky Sport F1",
    callsign: "SKF1",
    country: "Sports",
    category: "F1 & Moto",
    tags: ["Sports", "F1 & Moto"],
    language: "Italian",
    quality: "1080p",
    brandColors: ["#DC2626", "#210505"],
    streams: [
      {
        url: "https://example.com/f1.m3u8",
        label: "Primary 1080p",
        quality: "1080p",
        priority: 1,
        status: "online",
      },
    ],
  },
  {
    id: "crunchyroll",
    name: "Crunchyroll",
    callsign: "CRNCH",
    country: "Kids",
    category: "Anime",
    tags: ["Kids", "Anime"],
    language: "English",
    quality: "1080p",
    logo: "/logos/crunchyroll.png",
    brandColors: ["#EA580C", "#2A0F03"],
    streams: [
      {
        url: "https://example.com/crunch.m3u8",
        label: "Primary 1080p",
        quality: "1080p",
        priority: 1,
        status: "online",
      },
    ],
  },
  {
    id: "sony-yay",
    name: "Sony Yay!",
    callsign: "SYAY",
    country: "India",
    regions: ["Kids"],
    category: "Sony Channels",
    tags: ["Sony Channels", "Cartoon", "Kids"],
    language: "Hindi",
    quality: "720p",
    logo: "/logos/sony-yay.png",
    brandColors: ["#2563EB", "#0A1B47"],
    streams: [
      {
        url: "http://example.com/sonyyay.m3u8",
        label: "Primary 720p",
        quality: "720p",
        priority: 1,
        status: "online",
        proxyRecommended: true,
      },
    ],
  },
];

test("isExcludedChannel blocks Islamic/religious channels and preserves regular TV", () => {
  assert.equal(isExcludedChannel("Peace TV Bangla", "Religious"), true);
  assert.equal(isExcludedChannel("Madani Channel", "Islamic"), true);
  assert.equal(isExcludedChannel("Makkah Live", "General"), true);
  assert.equal(isExcludedChannel("Jamuna TV", "News"), false);
  assert.equal(isExcludedChannel("Crunchyroll", "Anime"), false);
});

test("deduplicateAndMergeChannels combines duplicate channel entries into one with multiple streams", () => {
  const dupes: Channel[] = [
    {
      ...sampleChannels[0],
      streams: [
        {
          url: "https://example.com/jamuna-720.m3u8",
          label: "720p",
          quality: "720p",
          priority: 2,
          status: "unknown",
        },
      ],
      quality: "720p",
    },
    {
      ...sampleChannels[0],
      id: "jamuna-tv-hd",
      name: "Jamuna TV HD",
      streams: [
        {
          url: "https://example.com/jamuna-1080.m3u8",
          label: "1080p",
          quality: "1080p",
          priority: 1,
          status: "online",
        },
      ],
      quality: "1080p",
    },
  ];

  const merged = deduplicateAndMergeChannels(dupes);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].streams.length, 2);
  assert.equal(merged[0].streams[0].quality, "1080p");
});

test("deduplicateAndMergeChannels folds regional name variants into one card", () => {
  const base = sampleChannels[0];
  const variant = (id: string, name: string, url: string): Channel => ({
    ...base,
    id,
    name,
    streams: [{ url, label: "Primary", quality: "720p", priority: 1, status: "online" }],
  });

  const merged = deduplicateAndMergeChannels([
    variant("rtv-bd", "RTV", "https://example.com/rtv-a.m3u8"),
    variant("rtv-bd-sd", "RTV (Bangladesh)", "https://example.com/rtv-b.m3u8"),
    variant("channel-s-bd", "Channel S", "https://example.com/channel-s.m3u8"),
    variant("channels-bd-sd", "Channel S (Bangladesh)", "https://example.com/channel-s.m3u8"),
    variant("banglavision", "Banglavision", "https://example.com/banglavision.m3u8"),
    variant("banglavision-bd-sd", "Bangla Vision", "https://example.com/banglavision.m3u8"),
    variant(
      "channels-uk-sd",
      "Channel S (United Kingdom)",
      "https://example.com/channel-s-uk.m3u8"
    ),
  ]);

  // One card per broadcast, but the United Kingdom feed stays its own channel.
  assert.deepEqual(merged.map((channel) => channel.id).sort(), [
    "banglavision",
    "channel-s-bd",
    "channels-uk-sd",
    "rtv-bd",
  ]);
  // The qualifier variants keep their own mirrors.
  assert.equal(merged.find((channel) => channel.id === "rtv-bd")?.streams.length, 2);
  // A repeated link is kept once.
  assert.equal(merged.find((channel) => channel.id === "channel-s-bd")?.streams.length, 1);
  assert.equal(merged.find((channel) => channel.id === "banglavision")?.streams.length, 1);
});

test("getNextStreamIndex advances across backup links and stops when exhausted", () => {
  const streams = sampleChannels[0].streams;
  const failed = new Set<number>([0]);

  const second = getNextStreamIndex(streams, 0, failed);
  assert.equal(second, 1);

  failed.add(1);
  const third = getNextStreamIndex(streams, 1, failed);
  assert.equal(third, 2);

  failed.add(2);
  const exhausted = getNextStreamIndex(streams, 2, failed);
  assert.equal(exhausted, null);
});

test("filterChannels supports Kids Cartoon & Anime, multi-tag India networks, Sports sub-hubs, and BD Bengali Music", () => {
  const kidsAll = filterChannels(sampleChannels, { country: "Kids" });
  assert.equal(kidsAll.length, 2);

  const kidsAnime = filterChannels(sampleChannels, { country: "Kids", category: "Anime" });
  assert.equal(kidsAnime.length, 1);
  assert.equal(kidsAnime[0].id, "crunchyroll");

  const kidsCartoon = filterChannels(sampleChannels, { country: "Kids", category: "Cartoon" });
  assert.equal(kidsCartoon.length, 1);
  assert.equal(kidsCartoon[0].id, "sony-yay");

  const indiaStar = filterChannels(sampleChannels, { country: "India", category: "Star Channels" });
  assert.equal(indiaStar.length, 2);

  const sportsCricket = filterChannels(sampleChannels, { country: "Sports", category: "Cricket" });
  assert.equal(sportsCricket.length, 1);
  assert.equal(sportsCricket[0].id, "star-sports-1");
});

test("proxy routing helpers handle auto, proxy, and direct modes accurately", () => {
  assert.equal(
    shouldStartWithProxy("http://116.90.120.149:8000/play/a11x/index.m3u8", "https:"),
    true
  );
  assert.equal(shouldPreferProxy("https://example.com/live.m3u8", "https:", "proxy", false), true);
  assert.equal(shouldPreferProxy("http://example.com/live.m3u8", "https:", "direct", true), false);
  assert.equal(shouldPreferProxy("http://example.com/live.m3u8", "http:", "auto", true), true);
  assert.equal(
    resolveStreamPlaybackUrl("https://example.com/live.m3u8", true),
    "/api/stream-proxy?url=https%3A%2F%2Fexample.com%2Flive.m3u8"
  );
  assert.equal(
    resolveStreamPlaybackUrl("https://example.com/live.m3u8", false),
    "https://example.com/live.m3u8"
  );
});

test("getChannelHealthStatus maps live (green), proxy/probing (yellow), and offline (red) states", () => {
  assert.equal(getChannelHealthStatus(sampleChannels[0]), "live");
  assert.equal(getChannelHealthStatus(sampleChannels[1]), "probe");
  assert.equal(getChannelHealthStatus(sampleChannels[7]), "probe");
  assert.equal(getChannelHealthStatus(sampleChannels[0], undefined, true), "probe");
  assert.equal(
    getChannelHealthStatus(sampleChannels[0], {
      channelId: "jamuna-tv",
      name: "Jamuna TV",
      country: "Bangladesh",
      category: "News",
      status: "offline",
      latencyMs: null,
      workingStreamIndex: 0,
      workingLabel: "Primary",
      streamCount: 1,
    }),
    "offline"
  );
  assert.equal(
    getChannelHealthStatus(sampleChannels[0], {
      channelId: "jamuna-tv",
      name: "Jamuna TV",
      country: "Bangladesh",
      category: "News",
      status: "proxy",
      latencyMs: 320,
      workingStreamIndex: 0,
      workingLabel: "Primary",
      streamCount: 1,
    }),
    "probe"
  );
});

test("getChannelHealthStatus flags a partly online channel as probe (yellow)", () => {
  const partial: Channel = {
    ...sampleChannels[0],
    streams: [
      { ...sampleChannels[0].streams[0], status: "online" },
      { ...sampleChannels[0].streams[1], status: "offline" },
    ],
  };

  assert.equal(getChannelHealthStatus(partial), "probe");
  assert.equal(
    getChannelHealthStatus(partial, {
      channelId: "jamuna-tv",
      name: "Jamuna TV",
      country: "Bangladesh",
      category: "News",
      status: "online",
      latencyMs: 240,
      workingStreamIndex: 1,
      workingLabel: "Backup 720p",
      streamCount: 2,
    }),
    "probe"
  );

  const dead: Channel = {
    ...partial,
    streams: partial.streams.map((stream) => ({ ...stream, status: "offline" })),
  };
  assert.equal(getChannelHealthStatus(dead), "offline");
});
