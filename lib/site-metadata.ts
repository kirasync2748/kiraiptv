import type { Metadata } from "next";
import { headers } from "next/headers";
import { resolveSiteOrigin } from "./site-origin";

export async function requestSiteOrigin(): Promise<string | null> {
  const requestHeaders = await headers();
  return resolveSiteOrigin(
    process.env.NEXT_PUBLIC_SITE_URL,
    requestHeaders.get("host"),
    requestHeaders.get("x-forwarded-proto")
  );
}

export async function pageMetadata(
  path: string,
  title: string,
  description: string
): Promise<Metadata> {
  const origin = await requestSiteOrigin();
  const url = origin ? new URL(path, origin).href : undefined;
  const image = origin ? new URL("/images/kiraiptv-social-preview.png", origin).href : undefined;
  const alt = "KiraIPTV live TV player and channel directory";

  return {
    metadataBase: origin ? new URL(origin) : undefined,
    title,
    description,
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      type: "website",
      siteName: "KiraIPTV",
      url,
      title,
      description,
      images: image ? [{ url: image, width: 1280, height: 640, alt }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: image ? [{ url: image, alt }] : undefined,
    },
  };
}
