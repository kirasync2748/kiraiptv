import { NextRequest } from "next/server";
import { loadChannelCatalog } from "@/lib/channels-server";
import type { Channel, ChannelVerificationResult } from "@/lib/types";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": UA,
        Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function probeStreamUrl(
  url: string,
  timeoutMs = 4500
): Promise<{ ok: boolean; latencyMs: number | null }> {
  const started = Date.now();
  try {
    const resp = await fetchWithTimeout(url, timeoutMs);
    if (!resp.ok) return { ok: false, latencyMs: null };
    const finalUrl = resp.url || url;
    const text = await resp.text();
    if (!text.includes("#EXTM3U")) {
      return { ok: false, latencyMs: null };
    }
    const entries = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    if (!entries.length) return { ok: false, latencyMs: null };

    const childUrl = new URL(entries[0], finalUrl).toString();
    const childResp = await fetchWithTimeout(childUrl, timeoutMs);
    if (!childResp.ok) return { ok: false, latencyMs: null };
    const buf = await childResp.arrayBuffer();
    if (buf.byteLength < 64) return { ok: false, latencyMs: null };
    return { ok: true, latencyMs: Date.now() - started };
  } catch {
    return { ok: false, latencyMs: null };
  }
}

async function verifyChannel(ch: Channel): Promise<ChannelVerificationResult> {
  for (let i = 0; i < ch.streams.length; i += 1) {
    const stream = ch.streams[i];
    const probe = await probeStreamUrl(stream.url);
    if (probe.ok) {
      const needsProxy = stream.url.startsWith("http://") || Boolean(stream.proxyRecommended);
      return {
        channelId: ch.id,
        name: ch.name,
        country: ch.country,
        category: ch.category,
        logo: ch.logo,
        status: needsProxy ? "proxy" : "online",
        latencyMs: probe.latencyMs,
        workingStreamIndex: i,
        workingLabel: stream.label,
        streamCount: ch.streams.length,
      };
    }
  }

  return {
    channelId: ch.id,
    name: ch.name,
    country: ch.country,
    category: ch.category,
    logo: ch.logo,
    status: "offline",
    latencyMs: null,
    workingStreamIndex: 0,
    workingLabel: ch.streams[0]?.label ?? "Primary",
    streamCount: ch.streams.length,
  };
}

export async function POST(request: NextRequest) {
  let targetIds: Set<string> | null = null;
  try {
    const body = (await request.json().catch(() => ({}))) as { channelIds?: string[] };
    if (Array.isArray(body.channelIds) && body.channelIds.length > 0) {
      targetIds = new Set(body.channelIds);
    }
  } catch {
    // Ignore malformed body
  }

  const catalog = loadChannelCatalog();
  const list = targetIds ? catalog.channels.filter((c) => targetIds.has(c.id)) : catalog.channels;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      };

      send({ type: "start", total: list.length });

      let cursor = 0;
      let online = 0;
      let proxy = 0;
      let offline = 0;
      const concurrency = 16;

      async function worker() {
        while (cursor < list.length) {
          const idx = cursor;
          cursor += 1;
          const ch = list[idx];
          const res = await verifyChannel(ch);
          if (res.status === "online") online += 1;
          else if (res.status === "proxy") proxy += 1;
          else offline += 1;
          const checked = online + proxy + offline;
          send({ type: "result", checked, total: list.length, result: res });
        }
      }

      await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, () => worker()));

      send({
        type: "done",
        checked: list.length,
        total: list.length,
        summary: {
          total: list.length,
          online,
          proxy,
          offline,
          checkedAt: new Date().toISOString(),
        },
      });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
