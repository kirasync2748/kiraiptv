import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Info } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import styles from "@/app/styles/pages/AboutPage.module.scss";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "About KiraIPTV — Public IPTV Link Index Disclaimer",
  description:
    "KiraIPTV only collects and organizes publicly available IPTV links found across the open web and does not host, stream, broadcast, or suggest any media.",
};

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
              We do not host, upload, stream, re-broadcast, control, or suggest any television
              channels or media content. All channel names, logos, and stream links belong to their
              respective public sources and broadcasters, and playback occurs directly without user
              accounts.
            </p>
          </div>

          <div className={styles.actions}>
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
