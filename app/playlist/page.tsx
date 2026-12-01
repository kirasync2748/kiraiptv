import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Clock3, Globe2, ListVideo, Radio, Tv } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { PlaylistActions } from "@/components/PlaylistActions";
import { loadPlaylistStats } from "@/lib/channels-server";
import { PLAYLIST_FILE_NAME, PLAYLIST_NAME, PLAYLIST_RAW_URL } from "@/lib/site-links";
import styles from "@/app/styles/pages/PlaylistPage.module.scss";

export const metadata: Metadata = {
  title: "Master Playlist — M3U Copy & Download",
  description:
    "Copy or download the KiraIPTV master M3U playlist: every curated channel and its mirrors in one file for VLC, TiviMate, IPTV Smarters and other players.",
  alternates: {
    canonical: "/playlist",
  },
};

const STEPS = [
  {
    title: "Copy the link",
    detail:
      "Use the copy button above, or download the file if your player imports local playlists.",
  },
  {
    title: "Open your player",
    detail:
      "In VLC choose Open Network Stream, or add a new M3U playlist in TiviMate, IPTV Smarters or OTT Navigator.",
  },
  {
    title: "Paste and play",
    detail:
      "Drop the address in, let the player read the list, and every channel appears with its backup mirrors.",
  },
];

function formatUpdated(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "recently";
  const formatted = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(date);
  return `${formatted} UTC`;
}

export default async function PlaylistPage() {
  const stats = await loadPlaylistStats();

  return (
    <div className={styles.page}>
      <Header />

      <main id="main" className={`app-container ${styles.main}`}>
        <section className={styles.hero} aria-labelledby="playlist-heading">
          <span className={styles.eyebrow}>
            <ListVideo size={14} aria-hidden="true" />
            Playlist
          </span>
          <h1 id="playlist-heading" className={styles.heroTitle}>
            {PLAYLIST_NAME}
          </h1>
          <p className={styles.heroLead}>
            The whole catalogue in a single M3U file — every channel and its backup mirrors, ready
            for VLC, TiviMate, IPTV Smarters or any player that accepts a playlist URL.
          </p>

          <div className={styles.chips}>
            <span className={styles.chip}>
              <Tv size={13} aria-hidden="true" />
              {stats.totalChannels} channels
            </span>
            <span className={styles.chip}>
              <Radio size={13} aria-hidden="true" />
              {stats.totalStreams} mirrors
            </span>
            <span className={styles.chip}>
              <Globe2 size={13} aria-hidden="true" />
              {stats.countryCount} countries
            </span>
            <span className={styles.chip}>
              <Clock3 size={13} aria-hidden="true" />
              Updated {formatUpdated(stats.updatedAt)}
            </span>
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="playlist-link-title">
          <div className={styles.panelHead}>
            <span className={styles.panelMark} aria-hidden="true">
              <Radio size={16} />
            </span>
            <div>
              <h2 id="playlist-link-title">Direct M3U link</h2>
              <p>This address always serves the latest published playlist.</p>
            </div>
          </div>

          <PlaylistActions url={PLAYLIST_RAW_URL} fileName={PLAYLIST_FILE_NAME} />
        </section>

        <section className={styles.steps} aria-labelledby="playlist-steps-title">
          <h2 id="playlist-steps-title">Load it in three steps</h2>
          <ol className={styles.stepList}>
            {STEPS.map((step, index) => (
              <li key={step.title} className={styles.step}>
                <span className={styles.stepIndex} aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <p className={styles.note}>
          The collector rebuilds this playlist after every channel refresh, so re-importing the link
          keeps your player current. Every channel, logo and stream link belongs to its respective
          public source — read the <Link href="/about">full disclaimer</Link>.
        </p>

        <div className={styles.footerActions}>
          <Link href="/" className={styles.backBtn}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to Live TV</span>
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
