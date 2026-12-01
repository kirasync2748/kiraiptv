"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { CheckCircle2, Play, RefreshCw, Shield, ShieldAlert, X } from "lucide-react";
import type { Channel, ChannelVerificationResult, LiveVerifyStatus } from "@/lib/types";
import { ChannelIcon } from "./ChannelIcon";
import styles from "@/app/styles/components/VerifyModal.module.scss";

interface VerifyModalProps {
  isOpen: boolean;
  onClose: () => void;
  channels: Channel[];
  results: Record<string, ChannelVerificationResult>;
  isRunning: boolean;
  progress: { checked: number; total: number };
  onStartVerify: () => void;
  onWatchChannel: (channel: Channel, forceProxy: boolean) => void;
}

type StatusFilter = "all" | LiveVerifyStatus;

export function VerifyModal({
  isOpen,
  onClose,
  channels,
  results,
  isRunning,
  progress,
  onStartVerify,
  onWatchChannel,
}: VerifyModalProps) {
  const [filter, setFilter] = useState<StatusFilter>("all");

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const resultList = useMemo(() => {
    const channelMap = new Map(channels.map((c) => [c.id, c]));
    return channels
      .map((c) => results[c.id])
      .filter((r): r is ChannelVerificationResult => Boolean(r))
      .map((r) => ({ ...r, channel: channelMap.get(r.channelId) }));
  }, [channels, results]);

  const counts = useMemo(() => {
    let online = 0;
    let proxy = 0;
    let offline = 0;
    for (const r of resultList) {
      if (r.status === "online") online += 1;
      else if (r.status === "proxy") proxy += 1;
      else offline += 1;
    }
    return { total: resultList.length, online, proxy, offline };
  }, [resultList]);

  const filteredResults = useMemo(() => {
    if (filter === "all") return resultList;
    return resultList.filter((r) => r.status === filter);
  }, [resultList, filter]);

  if (!isOpen) return null;

  const totalCount = progress.total || channels.length;
  const pct = totalCount > 0 ? Math.round((progress.checked / totalCount) * 100) : 0;

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="verify-modal-title"
        aria-describedby="verify-modal-description"
      >
        <div className={styles.header}>
          <div className={styles.headerText}>
            <h2 id="verify-modal-title" className={styles.title}>
              Live Stream Verifier
            </h2>
            <p className={styles.subtitle} id="verify-modal-description">
              Checking HLS manifests across {channels.length} channels with KiraProxy auto-routing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={styles.closeBtn}
            aria-label="Close stream verifier"
            autoFocus
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.statsGrid} data-testid="verify-summary">
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Checked</span>
            <span className={styles.statValue}>
              {progress.checked}/{totalCount}
              <small className={styles.statPct}> ({pct}%)</small>
            </span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Direct Live</span>
            <span className={`${styles.statValue} ${styles.statOnline}`}>{counts.online}</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Proxy Ready</span>
            <span className={`${styles.statValue} ${styles.statProxy}`}>{counts.proxy}</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Offline</span>
            <span className={`${styles.statValue} ${styles.statOffline}`}>{counts.offline}</span>
          </div>
        </div>

        <div className={styles.progressTrack} aria-hidden="true">
          <div className={styles.progressFill} style={{ width: `${pct}%` }} />
        </div>

        <div className={styles.controlsBar}>
          <div className={styles.filterTabs} role="group" aria-label="Filter verification results">
            {(
              [
                { id: "all", label: `All (${counts.total})` },
                { id: "online", label: `Live (${counts.online})` },
                { id: "proxy", label: `Proxy (${counts.proxy})` },
                { id: "offline", label: `Offline (${counts.offline})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`${styles.filterTab} ${filter === tab.id ? styles.filterTabActive : ""}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onStartVerify}
            disabled={isRunning}
            className={styles.rerunBtn}
          >
            <RefreshCw size={14} className={isRunning ? styles.spinIcon : ""} aria-hidden="true" />
            <span>{isRunning ? "Verifying..." : "Re-verify All"}</span>
          </button>
        </div>

        <div className={styles.list}>
          {filteredResults.length === 0 ? (
            <div className={styles.emptyList}>
              {isRunning ? "Probing live HLS streams..." : "No channels in this filter."}
            </div>
          ) : (
            filteredResults.map((item) => {
              const healthDot =
                item.status === "online" ? "live" : item.status === "proxy" ? "probe" : "offline";

              return (
                <div key={item.channelId} className={styles.row}>
                  <div className={styles.rowLeft}>
                    <ChannelIcon
                      callsign={item.channel?.callsign ?? item.name.slice(0, 4)}
                      name={item.name}
                      brandColors={item.channel?.brandColors ?? ["#3a2c27", "#140f0e"]}
                      logo={item.logo}
                      category={item.category}
                      size="sm"
                      statusDot={healthDot}
                    />
                    <span className={styles.rowName}>{item.name}</span>
                  </div>

                  <div className={styles.rowRight}>
                    {item.status === "online" ? (
                      <span className={styles.statusOnline}>
                        <CheckCircle2 size={13} aria-hidden="true" />
                        <span>Live</span>
                      </span>
                    ) : item.status === "proxy" ? (
                      <span className={styles.statusProxy}>
                        <Shield size={13} aria-hidden="true" />
                        <span>Proxy</span>
                      </span>
                    ) : (
                      <span className={styles.statusOffline}>
                        <ShieldAlert size={13} aria-hidden="true" />
                        <span>Offline</span>
                      </span>
                    )}

                    {item.channel && (
                      <button
                        type="button"
                        onClick={() => {
                          onWatchChannel(item.channel!, item.status === "proxy");
                          onClose();
                        }}
                        className={styles.watchBtn}
                      >
                        <Play size={12} fill="currentColor" aria-hidden="true" />
                        <span>{item.status === "proxy" ? "Proxy" : "Watch"}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </motion.div>
    </div>
  );
}
