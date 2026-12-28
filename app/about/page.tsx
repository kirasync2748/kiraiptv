import { pageMetadata } from "@/lib/site-metadata";
import Link from "next/link";
import { ArrowLeft, Info } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import styles from "@/app/styles/pages/AboutPage.module.scss";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return pageMetadata(
    "/about",
    "About & Disclaimer",
    "KiraIPTV organizes publicly available IPTV links from third-party sources and can relay playback without hosting the channels."
  );
}

export default function AboutPage() {
  return (
    <div className={styles.page}>
      <Header />

      <main id="main" className={`app-container ${styles.main}`}>
        <section className={styles.card} aria-labelledby="about-heading">
          <div className={styles.badge}>
            <Info size={16} aria-hidden="true" />
            <span>About KiraIPTV</span>
          </div>

          <h1 id="about-heading" className={styles.title}>
            Publicly Available IPTV Link Directory
          </h1>

          <div className={styles.body}>
            <p>
              KiraIPTV only collects IPTV stream links that are already publicly available on the
              internet and displays them in a single responsive player interface for convenient
              browsing.
            </p>
            <p>
              KiraIPTV does not host, upload, or control the channels. Channel names, logos, and
              stream links belong to their respective sources and broadcasters. Playback connects to
              a source directly or through a relay that fetches and forwards stream data; no account
              is needed to use the player.
            </p>
            <h2>How the directory works</h2>
            <p>
              Choose a channel to open its available sources. If a connection fails, the player can
              try another mirror or the relay before moving to the next channel. Availability can
              change without notice: a broadcaster may move a stream, restrict a region, or take a
              source offline. The status indicators are a guide, not a guarantee of playback.
            </p>
            <h2>Make the player yours</h2>
            <p>
              Arrange channels by dragging their cards, or focus a card and use the arrow keys. Your
              custom order is saved in this browser on this device. Open the player in fullscreen to
              fit the picture or fill the screen, and visit the help guide for touch gestures,
              keyboard shortcuts, and troubleshooting steps.
            </p>
            <h2>Sources and your connection</h2>
            <p>
              Channel links and artwork are provided by their respective sources. When you play or
              check a channel, your browser or the relay connects to those sources. The optional
              playlist link can also be used in compatible external players. Please follow the
              broadcaster’s terms and the rules that apply where you watch.
            </p>
          </div>

          <div className={styles.actions}>
            <Link href="/help" className={styles.helpBtn}>
              Read the player guide
            </Link>
            <Link href="/" className={styles.backBtn}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Live TV</span>
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
