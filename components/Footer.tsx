"use client";

import Link from "next/link";
import { ShieldCheck, Tv } from "lucide-react";
import { SOCIAL_ICONS } from "@/components/BrandIcons";
import { SOCIAL_LINKS } from "@/lib/site-links";
import styles from "@/app/styles/components/Footer.module.scss";

interface FooterProps {
  onOpenVerify?: () => void;
  isVerifying?: boolean;
  verifiedCount?: number | null;
}

export function Footer({ onOpenVerify, isVerifying = false, verifiedCount = null }: FooterProps) {
  const socialLinks = SOCIAL_LINKS.filter((link) => link.href);
  const verifyLabel = isVerifying
    ? "Verifying..."
    : verifiedCount !== null
      ? `Verified (${verifiedCount})`
      : "Verify channels";

  return (
    <footer className={styles.footer}>
      <div className={`app-container ${styles.inner}`}>
        <div className={styles.brandBlock}>
          <div className={styles.brandRow}>
            <span className={styles.brandMark} aria-hidden="true">
              <Tv size={14} strokeWidth={2.3} />
            </span>
            <span className={styles.brandName}>
              Kira<span className={styles.brandAccent}>IPTV</span>
            </span>
          </div>
          <p className={styles.tagline}>
            Live television from public sources, organised in one clean player.
          </p>
        </div>

        <nav className={styles.links} aria-label="Footer">
          <Link href="/" className={styles.link}>
            Live TV
          </Link>
          <Link href="/playlist" className={styles.link}>
            Playlist
          </Link>
          <Link href="/help" className={styles.link}>
            Help &amp; player guide
          </Link>
          <Link href="/about" className={styles.link}>
            About
          </Link>

          {onOpenVerify && (
            <button
              type="button"
              className={styles.verifyBtn}
              onClick={onOpenVerify}
              data-testid="footer-verify-btn"
              aria-label="Verify all live channels"
            >
              <ShieldCheck size={14} aria-hidden="true" />
              <span>{verifyLabel}</span>
            </button>
          )}

          <span className={styles.badge}>
            <span className={styles.badgeDot} aria-hidden="true" />
            No account needed
          </span>
        </nav>

        {socialLinks.length > 0 && (
          <nav className={styles.socials} aria-label="Community links">
            {socialLinks.map((link) => {
              const Icon = SOCIAL_ICONS[link.id];
              const isPlaceholder = link.href === "#";
              return isPlaceholder ? (
                <span
                  key={link.id}
                  className={styles.socialLink}
                  aria-label={`${link.label} link coming soon`}
                  aria-disabled="true"
                  title={`${link.label} coming soon`}
                >
                  <Icon size={16} aria-hidden="true" />
                </span>
              ) : (
                <a
                  key={link.id}
                  href={link.href}
                  className={styles.socialLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`KiraIPTV on ${link.label}`}
                  title={link.label}
                >
                  <Icon size={16} aria-hidden="true" />
                </a>
              );
            })}
          </nav>
        )}
      </div>

      <div className={`app-container ${styles.bottom}`}>
        <p>© 2026 KiraIPTV</p>
        <p>All channels and streams belong to their respective public sources.</p>
      </div>
    </footer>
  );
}
