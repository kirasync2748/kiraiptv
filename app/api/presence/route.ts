import { NextRequest, NextResponse } from "next/server";

const SESSION_TTL_MS = 60_000;

// Global in-memory active session registry (ephemeral anonymous tab IDs only, zero PII)
const globalStore = globalThis as unknown as {
  __kiraActiveSessions?: Map<string, number>;
};

function getSessionMap(): Map<string, number> {
  if (!globalStore.__kiraActiveSessions) {
    globalStore.__kiraActiveSessions = new Map<string, number>();
  }
  return globalStore.__kiraActiveSessions;
}

function pruneExpired(map: Map<string, number>, now: number): void {
  for (const [id, lastSeen] of map.entries()) {
    if (now - lastSeen > SESSION_TTL_MS) {
      map.delete(id);
    }
  }
}

export async function GET() {
  const now = Date.now();
  const sessions = getSessionMap();
  pruneExpired(sessions, now);

  return NextResponse.json(
    {
      activeUsers: sessions.size,
      updatedAt: new Date(now).toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}

export async function POST(request: NextRequest) {
  const now = Date.now();
  const sessions = getSessionMap();
  pruneExpired(sessions, now);

  let sessionId = "";
  try {
    const body = (await request.json()) as { sessionId?: string };
    if (
      typeof body.sessionId === "string" &&
      body.sessionId.length >= 8 &&
      body.sessionId.length <= 64
    ) {
      sessionId = body.sessionId;
    }
  } catch {
    // Allow fallback anonymous token if body is empty
  }

  if (sessionId) {
    sessions.set(sessionId, now);
  }

  return NextResponse.json(
    {
      activeUsers: Math.max(1, sessions.size),
      updatedAt: new Date(now).toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}

export async function DELETE(request: NextRequest) {
  const now = Date.now();
  const sessions = getSessionMap();
  pruneExpired(sessions, now);

  try {
    const body = (await request.json()) as { sessionId?: string };
    if (typeof body.sessionId === "string") {
      sessions.delete(body.sessionId);
    }
  } catch {
    // Ignore malformed unload payload
  }

  return NextResponse.json({
    activeUsers: sessions.size,
    updatedAt: new Date(now).toISOString(),
  });
}
