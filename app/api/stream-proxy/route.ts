import { NextRequest, NextResponse } from "next/server";

const BLOCKED_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\./,
  /^\[?::1\]?$/,
];

const DEFAULT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function isSafeExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname;
    if (BLOCKED_HOST_PATTERNS.some((re) => re.test(host))) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function rewritePlaylistUrls(playlist: string, baseUrl: string): string {
  const lines = playlist.split(/\r?\n/);
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith("#")) {
        return trimmed.replace(/URI="([^"]+)"/g, (_, uri: string) => {
          try {
            const resolved = new URL(uri, baseUrl).toString();
            return `URI="/api/stream-proxy?url=${encodeURIComponent(resolved)}"`;
          } catch {
            return `URI="${uri}"`;
          }
        });
      }
      try {
        const resolved = new URL(trimmed, baseUrl).toString();
        return `/api/stream-proxy?url=${encodeURIComponent(resolved)}`;
      } catch {
        return line;
      }
    })
    .join("\n");
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, Content-Type",
};

async function fetchUpstream(parsed: URL, rangeHeader: string | null, withOriginHeaders: boolean) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const headers: Record<string, string> = {
      "User-Agent": DEFAULT_UA,
      Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, video/mp2t, */*",
    };
    if (rangeHeader) {
      headers.Range = rangeHeader;
    }
    if (withOriginHeaders) {
      headers.Referer = `${parsed.origin}/`;
      headers.Origin = parsed.origin;
    }

    return await fetch(parsed.toString(), {
      signal: controller.signal,
      redirect: "follow",
      headers,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const targetParam = request.nextUrl.searchParams.get("url");
  if (!targetParam) {
    return NextResponse.json(
      { error: "Missing url parameter" },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const parsed = isSafeExternalUrl(targetParam);
  if (!parsed) {
    return NextResponse.json(
      { error: "Invalid or restricted stream URL" },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  try {
    const rangeHeader = request.headers.get("range");
    let upstream: Response;
    try {
      upstream = await fetchUpstream(parsed, rangeHeader, false);
    } catch {
      upstream = await fetchUpstream(parsed, rangeHeader, false);
    }
    if (upstream.status === 401 || upstream.status === 403) {
      upstream = await fetchUpstream(parsed, rangeHeader, true);
    } else if (upstream.status >= 500) {
      upstream = await fetchUpstream(parsed, rangeHeader, false);
    }

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: `Upstream returned ${upstream.status}` },
        { status: upstream.status, headers: CORS_HEADERS }
      );
    }

    const finalUrl = upstream.url || parsed.toString();
    const contentType = (
      upstream.headers.get("content-type") ?? "application/octet-stream"
    ).toLowerCase();
    const mightBePlaylist =
      contentType.includes("mpegurl") ||
      contentType.includes("text/") ||
      contentType.includes("octet-stream") ||
      finalUrl.toLowerCase().includes(".m3u8") ||
      finalUrl.toLowerCase().includes(".m3u");

    const rawBytes = await upstream.arrayBuffer();
    if (mightBePlaylist && rawBytes.byteLength < 2 * 1024 * 1024) {
      const headText = new TextDecoder().decode(rawBytes.slice(0, 64)).trimStart();
      if (headText.startsWith("#EXTM3U")) {
        const fullText = new TextDecoder().decode(rawBytes);
        const rewritten = rewritePlaylistUrls(fullText, finalUrl);
        return new NextResponse(rewritten, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
            "Cache-Control": "no-cache",
          },
        });
      }
    }

    const extraHeaders: Record<string, string> = {
      ...CORS_HEADERS,
      "Content-Type": contentType || "video/mp2t",
      "Cache-Control": "public, max-age=15",
    };
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) extraHeaders["Content-Range"] = contentRange;

    return new NextResponse(rawBytes, {
      status: upstream.status === 206 ? 206 : 200,
      headers: extraHeaders,
    });
  } catch {
    return NextResponse.json(
      { error: "Stream unreachable or timed out" },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
