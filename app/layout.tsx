import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/react";
import { JetBrains_Mono, Outfit, Plus_Jakarta_Sans } from "next/font/google";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import "./styles/globals.scss";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://kiraiptv.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "KiraIPTV — Live Bangladeshi, Indian, Kids Anime, Drama & Sports Streaming",
    template: "%s · KiraIPTV",
  },
  description:
    "Watch Bangladeshi 1080p/720p TV, Indian Zee & Star networks, West Bengal channels, Kids cartoons & anime, Pakistani & Turkish dramas, and live sports with KiraProxy relay and multi-link failover.",
  applicationName: "KiraIPTV",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "KiraIPTV",
    statusBarStyle: "black-translucent",
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "KiraIPTV — Live HD Television & Multi-Source Streaming",
    description:
      "Anonymous, zero-login live IPTV player featuring Bangladeshi 1080p/720p streams, Indian networks, Kids cartoon & anime, dramas, and sports with KiraProxy relay.",
    type: "website",
    siteName: "KiraIPTV",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "KiraIPTV — Live HD Television & Multi-Source Streaming",
    description:
      "Stream Bangladeshi 1080p/720p TV, Kids cartoon & anime, Star Sports, Zee & Star networks, and global news with instant KiraProxy failover.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0d0709",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${outfit.variable} ${jakarta.variable} ${jetbrains.variable}`}
    >
      <body suppressHydrationWarning>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
        <ServiceWorkerRegistrar />
        <Analytics />
      </body>
    </html>
  );
}
