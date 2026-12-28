"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { MotionConfig } from "motion/react";
import { RotateCcw } from "lucide-react";
import { filterChannels, getChannelHealthStatus } from "@/lib/channel-logic";
import { useChannelOrder } from "@/lib/use-channel-order";
import type { Channel, ChannelCatalog, ChannelVerificationResult } from "@/lib/types";
import { ChannelCard } from "./ChannelCard";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { ResetOrderDialog } from "./ResetOrderDialog";
import { VideoPlayer } from "./VideoPlayer";
import { InstallPrompt } from "./InstallPrompt";
import styles from "@/app/styles/components/KiraIptvApp.module.scss";

const VerifyModal = dynamic(() => import("./VerifyModal").then((module) => module.VerifyModal), {
  ssr: false,
});

interface KiraIptvAppProps {
  initialCatalog: ChannelCatalog;
  initialChannelId?: string;
}

export function KiraIptvApp({ initialCatalog, initialChannelId }: KiraIptvAppProps) {
  const channels = initialCatalog.channels;

  const { orderedChannels, isReady, hasCustomOrder, moveChannel, resetOrder } =
    useChannelOrder(channels);

  const [activeChannelId, setActiveChannelId] = useState<string | null>(initialChannelId ?? null);
  const [playerForceProxy, setPlayerForceProxy] = useState(false);
  const [playerNonce, setPlayerNonce] = useState(0);
  const [theaterMode, setTheaterMode] = useState(false);

  const [hasOpenedVerify, setHasOpenedVerify] = useState(false);
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [isResetOrderDialogOpen, setIsResetOrderDialogOpen] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyProgress, setVerifyProgress] = useState<{
    checked: number;
    total: number;
  }>({ checked: 0, total: channels.length });
  const [verificationMap, setVerificationMap] = useState<Record<string, ChannelVerificationResult>>(
    {}
  );

  const [activeUsers, setActiveUsers] = useState<number | null>(null);
  const verifyAbortRef = useRef<AbortController | null>(null);

  const visibleChannels = useMemo(() => filterChannels(orderedChannels, {}), [orderedChannels]);

  // No stored choice yet: the first channel of the visitor's own order plays.
  const activeChannel = useMemo(
    () =>
      channels.find((channel) => channel.id === activeChannelId) ??
      orderedChannels[0] ??
      channels[0],
    [activeChannelId, channels, orderedChannels]
  );

  // The stage stays pinned under the header at its own size; scrolling only
  // collapses the description bar.
  const stageRef = useRef<HTMLElement | null>(null);
  const isStuckRef = useRef(false);
  const [isStuck, setIsStuck] = useState(false);
  const [headerOffset, setHeaderOffset] = useState(66);

  // Personal channel order: drag a card straight away on desktop, press and
  // hold it on touch, so no separate grip control is needed.
  const dragRef = useRef<{
    sourceId: string;
    startX: number;
    startY: number;
    pointerType: string;
  } | null>(null);
  const dropTargetRef = useRef<string | null>(null);
  const draggingRef = useRef(false);
  const longPressRef = useRef<number | null>(null);
  const suppressSelectRef = useRef(false);
  const moveChannelRef = useRef(moveChannel);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  useEffect(() => {
    moveChannelRef.current = moveChannel;
  }, [moveChannel]);

  const startChannelDrag = useCallback(() => {
    const pending = dragRef.current;
    if (!pending || draggingRef.current) return;
    draggingRef.current = true;
    dropTargetRef.current = pending.sourceId;
    setDraggingId(pending.sourceId);
    setDropTargetId(pending.sourceId);
  }, []);

  useEffect(() => {
    return () => {
      verifyAbortRef.current?.abort();
    };
  }, []);

  // Track the real header height so the docked player never overlaps it.
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    if (!header) return;

    const update = () => setHeaderOffset(header.offsetHeight);
    update();

    const observer = new ResizeObserver(update);
    observer.observe(header);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  // Stuck-state + auto-hide share one passive, frame-throttled scroll listener.
  useEffect(() => {
    let frame = 0;

    const shortLandscape = window.matchMedia("(orientation: landscape) and (max-height: 500px)");
    const update = () => {
      frame = 0;
      const stage = stageRef.current;

      if (stage) {
        const stuck =
          !shortLandscape.matches && stage.getBoundingClientRect().top <= headerOffset + 1;
        if (stuck !== isStuckRef.current) {
          isStuckRef.current = stuck;
          setIsStuck(stuck);
        }
      }
    };

    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };

    frame = window.requestAnimationFrame(update);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [headerOffset]);

  // Anonymous real-time active viewer heartbeat (/api/presence)
  useEffect(() => {
    let tabId = "";
    try {
      tabId = sessionStorage.getItem("kira_anon_tab_id") ?? "";
      if (!tabId) {
        tabId =
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `anon-${Math.random().toString(36).slice(2, 14)}`;
        sessionStorage.setItem("kira_anon_tab_id", tabId);
      }
    } catch {
      tabId = `anon-${Math.random().toString(36).slice(2, 14)}`;
    }

    let cancelled = false;
    const pingPresence = async () => {
      // A hidden tab is not watching; skip the heartbeat until it returns.
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/presence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: tabId }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { activeUsers?: number };
        if (!cancelled && typeof data.activeUsers === "number") {
          setActiveUsers(data.activeUsers);
        }
      } catch {
        // Silent network fallback
      }
    };

    void pingPresence();
    const interval = window.setInterval(pingPresence, 20_000);

    const handleVisibility = () => {
      if (!document.hidden) void pingPresence();
    };

    const handleLeave = () => {
      try {
        fetch("/api/presence", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: tabId }),
          keepalive: true,
        }).catch(() => {});
      } catch {
        // Ignore unload errors
      }
    };

    window.addEventListener("pagehide", handleLeave);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("pagehide", handleLeave);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const scrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleSelectChannel = useCallback((channel: Channel, forceProxy = false) => {
    setActiveChannelId(channel.id);
    setPlayerForceProxy(forceProxy);
    setPlayerNonce((nonce) => nonce + 1);
  }, []);

  const handleCardSelect = useCallback(
    (channel: Channel) => {
      if (suppressSelectRef.current) {
        suppressSelectRef.current = false;
        return;
      }
      // Switching channels never moves the page: the stage is already pinned.
      handleSelectChannel(channel);
    },
    [handleSelectChannel]
  );

  const handleStartVerify = useCallback(async () => {
    verifyAbortRef.current?.abort();
    const controller = new AbortController();
    verifyAbortRef.current = controller;

    setIsVerifying(true);
    setVerifyProgress({ checked: 0, total: channels.length });
    setVerificationMap({});

    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        setIsVerifying(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        const batch: ChannelVerificationResult[] = [];
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const event = JSON.parse(trimmed) as
              | { type: "start"; total: number }
              | {
                  type: "result";
                  checked?: number;
                  total?: number;
                  result: ChannelVerificationResult;
                }
              | { type: "done"; checked?: number; total?: number };

            if (event.type === "start") {
              setVerifyProgress({ checked: 0, total: event.total });
            } else if (event.type === "result") {
              batch.push(event.result);
              setVerifyProgress((prev) => ({
                checked: typeof event.checked === "number" ? event.checked : prev.checked + 1,
                total: typeof event.total === "number" ? event.total : prev.total,
              }));
            } else if (event.type === "done") {
              setVerifyProgress((prev) => ({
                checked: typeof event.checked === "number" ? event.checked : prev.total,
                total: typeof event.total === "number" ? event.total : prev.total,
              }));
            }
          } catch {
            // Ignore malformed line
          }
        }

        if (batch.length > 0) {
          setVerificationMap((prev) => {
            const next = { ...prev };
            for (const item of batch) {
              next[item.channelId] = item;
            }
            return next;
          });
        }
      }
    } catch {
      // Aborted or interrupted
    } finally {
      if (!controller.signal.aborted) {
        setIsVerifying(false);
      }
    }
  }, [channels.length]);

  const handleOpenVerify = useCallback(() => {
    setHasOpenedVerify(true);
    setIsVerifyModalOpen(true);
    if (Object.keys(verificationMap).length === 0 && !isVerifying) {
      void handleStartVerify();
    }
  }, [handleStartVerify, isVerifying, verificationMap]);

  const getHealthStatus = useCallback(
    (channel: Channel) => getChannelHealthStatus(channel, verificationMap[channel.id], isVerifying),
    [verificationMap, isVerifying]
  );

  const verifiedOnlineCount = useMemo(() => {
    const entries = Object.values(verificationMap);
    if (entries.length === 0) return null;
    return entries.filter((item) => item.status === "online" || item.status === "proxy").length;
  }, [verificationMap]);

  const handlePrevNextChannel = useCallback(
    (direction: -1 | 1) => {
      if (!orderedChannels.length) return;
      const idx = orderedChannels.findIndex((channel) => channel.id === activeChannel.id);
      const nextIdx =
        idx === -1 ? 0 : (idx + direction + orderedChannels.length) % orderedChannels.length;
      handleSelectChannel(orderedChannels[nextIdx]);
    },
    [activeChannel.id, handleSelectChannel, orderedChannels]
  );

  // Reordering changes the grid order only; the channel on air keeps playing.
  const handleMoveChannel = useCallback(
    (sourceId: string, targetId: string) => {
      setActiveChannelId((current) => current ?? activeChannel.id);
      moveChannel(sourceId, targetId);
    },
    [activeChannel.id, moveChannel]
  );

  const handleGridPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;

      const target = event.target as HTMLElement;
      const card = target.closest<HTMLElement>("[data-channel-id]");
      const id = card?.dataset.channelId;
      if (!id) return;

      dragRef.current = {
        sourceId: id,
        startX: event.clientX,
        startY: event.clientY,
        pointerType: event.pointerType,
      };

      if (event.pointerType === "mouse") return;

      if (longPressRef.current !== null) window.clearTimeout(longPressRef.current);
      longPressRef.current = window.setTimeout(() => {
        longPressRef.current = null;
        startChannelDrag();
      }, 320);
    },
    [startChannelDrag]
  );

  useEffect(() => {
    const clearLongPress = () => {
      if (longPressRef.current !== null) {
        window.clearTimeout(longPressRef.current);
        longPressRef.current = null;
      }
    };

    const finish = (commit: boolean) => {
      clearLongPress();
      const pending = dragRef.current;
      const targetId = dropTargetRef.current;
      const wasDragging = draggingRef.current;

      dragRef.current = null;
      dropTargetRef.current = null;
      draggingRef.current = false;
      setDraggingId(null);
      setDropTargetId(null);

      if (!wasDragging || !pending) return;
      // The click that follows a drop must not open the channel.
      suppressSelectRef.current = true;
      window.setTimeout(() => {
        suppressSelectRef.current = false;
      }, 350);
      if (commit && targetId && targetId !== pending.sourceId) {
        moveChannelRef.current(pending.sourceId, targetId);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const pending = dragRef.current;
      if (!pending) return;

      if (!draggingRef.current) {
        const moved = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
        if (moved < 8) return;
        clearLongPress();
        if (pending.pointerType !== "mouse") {
          // A swipe over the grid is a scroll, not a reorder.
          dragRef.current = null;
          return;
        }
        startChannelDrag();
      }

      const element = document.elementFromPoint(event.clientX, event.clientY);
      const card =
        element instanceof Element ? element.closest<HTMLElement>("[data-channel-id]") : null;
      const id = card?.dataset.channelId;
      if (id && id !== dropTargetRef.current) {
        dropTargetRef.current = id;
        setDropTargetId(id);
      }
    };

    const onPointerUp = () => finish(true);
    const onPointerCancel = () => finish(false);
    const onTouchMove = (event: TouchEvent) => {
      if (draggingRef.current) event.preventDefault();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("touchmove", onTouchMove, { passive: false });

    return () => {
      clearLongPress();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [startChannelDrag]);

  const handleGridKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      const card = target.closest<HTMLElement>("[data-channel-id]");
      const id = card?.dataset.channelId;
      if (!id) return;

      const direction =
        event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : event.key === "ArrowRight" || event.key === "ArrowDown"
            ? 1
            : 0;
      if (!direction) return;

      event.preventDefault();
      const index = orderedChannels.findIndex((channel) => channel.id === id);
      const neighbor = orderedChannels[index + direction];
      if (neighbor) {
        handleMoveChannel(id, neighbor.id);
      }
    },
    [handleMoveChannel, orderedChannels]
  );

  const countLabel = `${channels.length} channels`;

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="top"
        className={styles.page}
        style={{ "--header-offset": `${headerOffset}px` } as CSSProperties}
      >
        <Header onSelectHome={scrollToTop} activeUsers={activeUsers} />

        <main id="main" className={`app-container ${styles.main}`}>
          {/* Full-Stage Broadcast Theater */}
          <section
            ref={stageRef}
            className={`${styles.theaterStage} ${isStuck ? styles.theaterStageStuck : ""}`}
            aria-label="Broadcast theater"
          >
            {isReady ? (
              <VideoPlayer
                channel={activeChannel}
                restartNonce={playerNonce}
                healthStatus={getHealthStatus(activeChannel)}
                initialForceProxy={playerForceProxy}
                onPrevChannel={() => handlePrevNextChannel(-1)}
                onNextChannel={() => handlePrevNextChannel(1)}
                theaterMode={theaterMode}
                onToggleTheater={() => setTheaterMode((value) => !value)}
                pinned={isStuck}
              />
            ) : (
              <div className={styles.stageSkeleton} aria-hidden="true" />
            )}
          </section>

          {/* Direct All Channels Grid */}
          <section className={styles.directorySection} aria-label="All live channels">
            <div className={styles.directoryHeader}>
              <div className={styles.headingGroup}>
                <span className={styles.eyebrow}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  Channel directory
                </span>
                <div className={styles.headingRow}>
                  <h2 className={styles.sectionHeading}>All Channels</h2>
                  <span className={styles.channelCount} data-testid="results-count">
                    {countLabel}
                  </span>
                  {hasCustomOrder && (
                    <button
                      type="button"
                      className={styles.resetOrder}
                      onClick={() => setIsResetOrderDialogOpen(true)}
                      aria-haspopup="dialog"
                      title="Restore the default channel order"
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      <span>Reset order</span>
                    </button>
                  )}
                </div>
                <p className={styles.directoryHint}>
                  Select a channel to switch. To reorder, drag a card or touch and hold before
                  dragging.
                </p>
              </div>
            </div>

            <div
              className={`${styles.channelGrid} ${draggingId ? styles.gridDragging : ""}`}
              data-testid="channel-grid"
              data-loading="false"
              onPointerDown={handleGridPointerDown}
              onKeyDown={handleGridKeyDown}
              onDragStart={(event) => event.preventDefault()}
              onContextMenu={(event) => {
                if (draggingRef.current) event.preventDefault();
              }}
            >
              {visibleChannels.map((channel) => (
                <ChannelCard
                  key={channel.id}
                  channel={channel}
                  isActive={channel.id === activeChannel.id}
                  healthStatus={getHealthStatus(channel)}
                  isDragging={channel.id === draggingId}
                  isDropTarget={channel.id === dropTargetId && channel.id !== draggingId}
                  onSelect={handleCardSelect}
                />
              ))}
            </div>
          </section>
        </main>

        <Footer
          onOpenVerify={handleOpenVerify}
          isVerifying={isVerifying}
          verifiedCount={verifiedOnlineCount}
        />

        <ResetOrderDialog
          isOpen={isResetOrderDialogOpen}
          onCancel={() => setIsResetOrderDialogOpen(false)}
          onConfirm={() => {
            resetOrder();
            setIsResetOrderDialogOpen(false);
          }}
        />

        <InstallPrompt />

        {hasOpenedVerify && (
          <VerifyModal
            isOpen={isVerifyModalOpen}
            onClose={() => setIsVerifyModalOpen(false)}
            channels={channels}
            results={verificationMap}
            isRunning={isVerifying}
            progress={verifyProgress}
            onStartVerify={handleStartVerify}
            onWatchChannel={(channel, forceProxy) => {
              handleSelectChannel(channel, forceProxy);
            }}
          />
        )}
      </div>
    </MotionConfig>
  );
}
