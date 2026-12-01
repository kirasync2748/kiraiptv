"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import { Wifi, WifiLow, WifiOff } from "lucide-react";
import { categoryAccent } from "@/lib/category-theme";
import type { ChannelHealthStatus } from "@/lib/types";
import styles from "@/app/styles/components/ChannelIcon.module.scss";

interface ChannelIconProps {
  callsign: string;
  name: string;
  brandColors: [string, string];
  logo?: string;
  category?: string;
  size?: "sm" | "md" | "lg" | "xl";
  statusDot?: ChannelHealthStatus;
  /** Overrides the default health wording, e.g. with mirror counts. */
  statusLabel?: string;
}

const DEFAULT_LOGO = "/icon.svg";

const STATUS_LABEL_MAP: Record<ChannelHealthStatus, string> = {
  live: "Online — mirrors responding",
  probe: "Partly online — not every mirror responds",
  offline: "Offline — no mirror responds",
};

// Full bars = every source answers, one bar = a source is down, off = all down.
const STATUS_ICON_MAP: Record<ChannelHealthStatus, typeof Wifi> = {
  live: Wifi,
  probe: WifiLow,
  offline: WifiOff,
};

export function ChannelIcon({
  callsign,
  name,
  brandColors,
  logo,
  category,
  size = "md",
  statusDot,
  statusLabel,
}: ChannelIconProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [primary, dark] = brandColors;
  const accent = category ? categoryAccent(category) : primary;
  const label = callsign.slice(0, 5).toUpperCase();

  const StatusIcon = statusDot ? STATUS_ICON_MAP[statusDot] : null;
  const healthLabel = statusDot ? (statusLabel ?? STATUS_LABEL_MAP[statusDot]) : undefined;

  const statusIndicator =
    statusDot && StatusIcon ? (
      <span
        className={`${styles.statusBadge} ${styles[`badge_${statusDot}`]}`}
        role="img"
        title={healthLabel}
        aria-label={healthLabel}
        data-health={statusDot}
      >
        <StatusIcon strokeWidth={2.8} aria-hidden="true" />
      </span>
    ) : null;

  return (
    <div className={`${styles.shell} ${styles[size]}`} title={name}>
      {logo && !imgFailed ? (
        <div className={styles.logoFrame} style={{ "--cat-color": accent } as CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logo}
            alt={`${name} logo`}
            className={styles.logoImg}
            loading="lazy"
            decoding="async"
            draggable={false}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
          />
        </div>
      ) : (
        <div
          className={styles.badge}
          style={{
            background: `linear-gradient(145deg, ${primary} 0%, ${dark} 100%)`,
            borderColor: `${primary}66`,
          }}
          aria-hidden="true"
        >
          <span className={styles.shine} />
          <span className={styles.defaultMark}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DEFAULT_LOGO} alt="" loading="lazy" decoding="async" draggable={false} />
          </span>
          <span className={styles.callsign}>{label}</span>
        </div>
      )}

      {statusIndicator}
    </div>
  );
}
