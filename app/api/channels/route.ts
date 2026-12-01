import { NextRequest, NextResponse } from "next/server";
import { loadChannelCatalog } from "@/lib/channels-server";
import { filterChannels, getChannelStats } from "@/lib/channel-logic";

export async function GET(request: NextRequest) {
  try {
    const catalog = loadChannelCatalog();
    const { searchParams } = new URL(request.url);

    const country = searchParams.get("country") ?? undefined;
    const category = searchParams.get("category") ?? undefined;
    const quality = searchParams.get("quality") ?? undefined;

    const filtered = filterChannels(catalog.channels, {
      country,
      category,
      quality,
    });

    return NextResponse.json(
      {
        name: catalog.name,
        updatedAt: catalog.updatedAt,
        lastHealthCheckAt: catalog.lastHealthCheckAt ?? null,
        countries: catalog.countries,
        categories: catalog.categories,
        stats: getChannelStats(filtered),
        channels: filtered,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (error) {
    console.error("Failed to load channel catalog:", error);
    return NextResponse.json({ error: "Unable to load channel catalog" }, { status: 500 });
  }
}
