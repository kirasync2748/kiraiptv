import type { MetadataRoute } from "next";

import { requestSiteOrigin } from "@/lib/site-metadata";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await requestSiteOrigin();
  if (!origin) return [];
  return ["/", "/playlist", "/help", "/about"].map((path) => ({
    url: new URL(path, origin).href,
  }));
}
