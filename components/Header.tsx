"use client";

import Link from "next/link";
import { Radio, Tv, Users } from "lucide-react";
import styles from "@/app/styles/components/Header.module.scss";

interface HeaderProps {
  onSelectHome?: () => void;
  activeUsers?: number | null;
}

export function Header({ onSelectHome, activeUsers }: HeaderProps) {
  const viewerCount = activeUsers ?? 1;
  const viewerLabel = `${viewerCount} ${viewerCount === 1 ? "active user" : "active users"}`;

  return (
    <header className={styles.header} data-site-header>
      <div className={`app-container ${styles.inner}`}>
        <div className={styles.leftGroup}>
          <Link
            href="/"
            className={styles.brand}
            onClick={(e) => {
              if (onSelectHome) {
                e.preventDefault();
                onSelectHome();
              }
            }}
          >
            <span className={styles.brandMark} aria-hidden="true">
              <Tv size={17} strokeWidth={2.3} />
            </span>
            <span className={styles.brandText}>
              Kira<span className={styles.brandAccent}>IPTV</span>
            </span>
          </Link>
        </div>

        <div className={styles.actions}>
          {activeUsers !== undefined && (
            <div
              className={styles.viewerCount}
              data-testid="active-users-count"
              aria-live="polite"
              title="Approximate active viewers on this server"
            >
              <span className={styles.livePulse} aria-hidden="true" />
              <Users size={13} aria-hidden="true" />
              <span>{viewerLabel}</span>
            </div>
          )}

          {!onSelectHome && (
            <Link href="/" className={styles.watchBtn}>
              <Radio size={15} aria-hidden="true" />
              <span>Watch Live</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
