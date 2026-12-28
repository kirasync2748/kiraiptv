import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/react";
import { JetBrains_Mono, Outfit, Plus_Jakarta_Sans } from "next/font/google";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import { pageMetadata } from "@/lib/site-metadata";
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
  preload: false,
  display: "swap",
});

const homeTitle = "KiraIPTV — Live TV, Sports & International Channels";
const homeDescription =
  "Browse and watch live TV channels from Bangladesh, India, and around the world. Switch between available sources and download the master M3U playlist.";

export async function generateMetadata(): Promise<Metadata> {
  return {
    ...(await pageMetadata("/", homeTitle, homeDescription)),
    title: {
      default: homeTitle,
      template: "%s · KiraIPTV",
    },
    applicationName: "KiraIPTV",
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      title: "KiraIPTV",
      statusBarStyle: "black-translucent",
    },
  };
}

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
