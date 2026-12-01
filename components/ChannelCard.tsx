"use client";

import { memo } from "react";
import type { Channel, ChannelHealthStatus } from "@/lib/types";
import { ChannelIcon } from "./ChannelIcon";
import styles from "@/app/styles/components/ChannelCard.module.scss";

interface ChannelCardProps {
  channel: Channel;
  isActive: boolean;
  healthStatus?: ChannelHealthStatus;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onSelect: (channel: Channel) => void;
}

export const ChannelCard = memo(function ChannelCard({
  channel,
  isActive,
  healthStatus = "live",
  isDragging = false,
  isDropTarget = false,
  onSelect,
}: ChannelCardProps) {
  const totalMirrors = channel.streams.length;
  const onlineMirrors = channel.streams.filter((stream) => stream.status === "online").length;
  const statusLabel =
    healthStatus === "offline"
      ? "Offline — no mirror responds"
      : healthStatus === "probe"
        ? onlineMirrors > 0 && totalMirrors > 1
          ? `Partly online — ${onlineMirrors} of ${totalMirrors} mirrors answer`
          : "Partly online — one mirror answering"
        : totalMirrors > 1
          ? `Online — all ${totalMirrors} mirrors answer`
          : "Online";

  return (
    <article
      className={`${styles.card} ${isActive ? styles.cardActive : ""} ${
        isDragging ? styles.cardDragging : ""
      } ${isDropTarget ? styles.cardDropTarget : ""}`}
      data-testid={`channel-card-${channel.id}`}
      data-channel-id={channel.id}
    >
      <span className={styles.cardGlow} aria-hidden="true" />

      {isActive && (
        <span className={styles.onAir} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}

      <button
        type="button"
        onClick={() => onSelect(channel)}
        className={styles.selectButton}
        aria-label={`Watch ${channel.name}`}
        aria-current={isActive ? "true" : undefined}
      >
        <span className={styles.iconWrap}>
          <ChannelIcon
            callsign={channel.callsign}
            name={channel.name}
            brandColors={channel.brandColors}
            logo={channel.logo}
            category={channel.category}
            size="xl"
            statusDot={healthStatus}
            statusLabel={statusLabel}
          />
        </span>

        <h3 className={styles.title}>{channel.name}</h3>
      </button>
    </article>
  );
});
