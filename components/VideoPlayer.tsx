"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Hls from "hls.js";
import Image from "next/image";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  List,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RectangleHorizontal,
  Settings2,
  Shield,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  getNextStreamIndex,
  resolveStreamPlaybackUrl,
  shouldPreferProxy,
} from "@/lib/channel-logic";
import { playerGestureLevel, playerGesturePoint } from "@/lib/player-gestures";
import { playerShortcut } from "@/lib/player-shortcuts";
import { togglePlayerMute } from "@/lib/player-volume";
import type { GesturePoint } from "@/lib/player-gestures";
import type { Channel, ChannelHealthStatus, ProxyMode } from "@/lib/types";
import { ChannelIcon } from "./ChannelIcon";
import styles from "@/app/styles/components/VideoPlayer.module.scss";

interface VideoPlayerProps {
  channel: Channel;
  healthStatus?: ChannelHealthStatus;
  initialForceProxy?: boolean;
  onPrevChannel: () => void;
  onNextChannel: () => void;
  theaterMode: boolean;
  onToggleTheater: () => void;
  /** True while the stage is pinned under the header. */
  pinned?: boolean;
  /** Bumped by the parent to restart playback without remounting the player. */
  restartNonce?: number;
}

type PlaybackPhase = "loading" | "playing" | "failover" | "offline";

interface QualityLevelOption {
  index: number;
  label: string;
}

// Controls and the top channel bar fade out after this much idle time.
const CONTROLS_HIDE_DELAY = 5000;
// Move on after five seconds when every source for a channel has failed.
const AUTO_ADVANCE_DELAY = 5000;

type FullscreenMode = "native" | "fallback";
type GestureKind = "brightness" | "volume";
type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: "landscape") => Promise<void>;
};

function isTouchLayout() {
  return window.matchMedia("(pointer: coarse)").matches;
}

export function VideoPlayer({
  channel,
  healthStatus = "live",
  initialForceProxy = false,
  onPrevChannel,
  onNextChannel,
  theaterMode,
  onToggleTheater,
  pinned = false,
  restartNonce = 0,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const volumeSliderRef = useRef<HTMLInputElement | null>(null);
  const lastAudibleVolumeRef = useRef(0.85);
  const fullscreenButtonRef = useRef<HTMLButtonElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const streamMenuRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const controlsCanHideRef = useRef(false);
  const suppressClickRef = useRef(false);
  const onNextChannelRef = useRef(onNextChannel);

  const [streamIndex, setStreamIndex] = useState(0);
  const [failedIndices, setFailedIndices] = useState<number[]>([]);
  const [proxyMode, setProxyMode] = useState<ProxyMode>(initialForceProxy ? "proxy" : "auto");
  const [useProxy, setUseProxy] = useState(() => {
    const first = channel.streams[0];
    if (!first) return false;
    const proto = typeof window !== "undefined" ? window.location.protocol : "http:";
    return shouldPreferProxy(
      first.url,
      proto,
      initialForceProxy ? "proxy" : "auto",
      first.proxyRecommended
    );
  });
  const [phase, setPhase] = useState<PlaybackPhase>("loading");
  const [statusMessage, setStatusMessage] = useState(
    `Connecting to ${channel.name} (${channel.streams[0]?.label ?? "Primary"})...`
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [fullscreenMode, setFullscreenMode] = useState<FullscreenMode | null>(null);
  const [fillVideo, setFillVideo] = useState(false);
  const [brightness, setBrightness] = useState(1);
  const [gestureFeedback, setGestureFeedback] = useState<string | null>(null);
  const gestureTimerRef = useRef<number | undefined>(undefined);
  const orientationLockedRef = useRef(false);
  const fullscreenPendingRef = useRef(false);
  const gestureRef = useRef<{
    id: number;
    start: GesturePoint;
    bounds: DOMRect;
    rotated: boolean;
    kind: GestureKind;
    level: number;
    active: boolean;
  } | null>(null);
  const isFullscreen = fullscreenMode !== null;
  const [qualityLevels, setQualityLevels] = useState<QualityLevelOption[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<number>(-1);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [showVolumeMenu, setShowVolumeMenu] = useState(false);
  const [showStreamMenu, setShowStreamMenu] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [controlsIdle, setControlsIdle] = useState(false);
  const [autoAdvanceIn, setAutoAdvanceIn] = useState(AUTO_ADVANCE_DELAY / 1000);

  // A channel switch resets playback in place instead of remounting the player.
  // Remounting dropped fullscreen and pushed the volume back to its default on
  // every Next/Previous press; the stage, the video element and the viewer's
  // volume now survive the switch. The parent's restart counter covers a
  // deliberate restart of the channel that is already on air.
  const playbackKey = `${channel.id}:${restartNonce}`;
  const [activePlaybackKey, setActivePlaybackKey] = useState(playbackKey);
  if (activePlaybackKey !== playbackKey) {
    setActivePlaybackKey(playbackKey);
    const firstStream = channel.streams[0];
    const pageProtocol = typeof window !== "undefined" ? window.location.protocol : "http:";
    const nextProxyMode: ProxyMode = initialForceProxy ? "proxy" : "auto";
    setStreamIndex(0);
    setFailedIndices([]);
    setProxyMode(nextProxyMode);
    setUseProxy(
      firstStream
        ? shouldPreferProxy(
            firstStream.url,
            pageProtocol,
            nextProxyMode,
            firstStream.proxyRecommended
          )
        : false
    );
    setPhase("loading");
    setStatusMessage(`Connecting to ${channel.name} (${firstStream?.label ?? "Primary"})...`);
    setIsPlaying(false);
    setQualityLevels([]);
    setSelectedLevel(-1);
    setShowQualityMenu(false);
    setShowVolumeMenu(false);
    setShowStreamMenu(false);
    setCopiedUrl(false);
    setAutoAdvanceIn(AUTO_ADVANCE_DELAY / 1000);
    setRetryNonce((nonce) => nonce + 1);
  }

  const canAutoHide =
    phase === "playing" && isPlaying && !showStreamMenu && !showQualityMenu && !showVolumeMenu;
  const controlsVisible = !canAutoHide || !controlsIdle;

  const activeStream = channel.streams[streamIndex] ?? channel.streams[0];

  const resolvedUrl = useMemo(() => {
    if (!activeStream) return "";
    return resolveStreamPlaybackUrl(activeStream.url, useProxy);
  }, [activeStream, useProxy]);

  const advanceFailover = useCallback(
    (reason: string) => {
      if (
        !useProxy &&
        proxyMode !== "direct" &&
        activeStream?.url.startsWith("http") &&
        !activeStream.url.includes(".example")
      ) {
        setUseProxy(true);
        setPhase("failover");
        setStatusMessage(`Retrying ${activeStream.label} via KiraProxy Relay...`);
        return;
      }

      const nextFailed = Array.from(new Set([...failedIndices, streamIndex]));
      setFailedIndices(nextFailed);

      const nextIndex = getNextStreamIndex(channel.streams, streamIndex, new Set(nextFailed));

      if (nextIndex !== null) {
        const nextStream = channel.streams[nextIndex];
        const pageProto = typeof window !== "undefined" ? window.location.protocol : "http:";
        setUseProxy(
          shouldPreferProxy(nextStream.url, pageProto, proxyMode, nextStream.proxyRecommended)
        );
        setStreamIndex(nextIndex);
        setPhase("failover");
        setStatusMessage(
          `${reason} — Switching automatically to Mirror ${nextIndex + 1} of ${channel.streams.length} (${nextStream.quality})...`
        );
      } else {
        setPhase("offline");
        setIsPlaying(false);
        setAutoAdvanceIn(AUTO_ADVANCE_DELAY / 1000);
      }
    },
    [activeStream, channel.streams, failedIndices, proxyMode, streamIndex, useProxy]
  );

  const advanceFailoverRef = useRef(advanceFailover);
  useEffect(() => {
    advanceFailoverRef.current = advanceFailover;
  }, [advanceFailover]);

  const activeStreamLabelRef = useRef(activeStream?.label ?? "Primary");
  useEffect(() => {
    activeStreamLabelRef.current = activeStream?.label ?? "Primary";
  }, [activeStream?.label]);

  useEffect(() => {
    onNextChannelRef.current = onNextChannel;
  }, [onNextChannel]);

  // Keep video element volume & mute synced without reinitializing HLS
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = isMuted;
  }, [volume, isMuted]);

  const isOffline = phase === "offline";

  // Shown over the stage whenever every mirror for this channel has failed.
  const offlineMessage = `All ${channel.streams.length} broadcast mirror${
    channel.streams.length === 1 ? "" : "s"
  } failed to respond on this network. Switching to the next channel in ${autoAdvanceIn}s.`;

  // Initialize HLS or native playback when stream URL or retryNonce changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !resolvedUrl || isOffline) return;

    let cancelled = false;
    let mediaRecoveries = 0;
    let attemptedAutoplay = false;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    // A fresh source always starts on Auto quality with its menu closed.
    setQualityLevels([]);
    setSelectedLevel(-1);
    setShowQualityMenu(false);

    const loadTimer = window.setTimeout(() => {
      if (!cancelled && video.readyState < 2) {
        advanceFailoverRef.current("Stream timed out");
      }
    }, 6500);

    const handleCanPlay = () => {
      if (cancelled) return;
      window.clearTimeout(loadTimer);
      setControlsIdle(false);
      setPhase("playing");
      setStatusMessage(`Live · ${activeStreamLabelRef.current}`);
      if (!attemptedAutoplay) {
        attemptedAutoplay = true;
        // A later canplay event must not undo a viewer's explicit pause.
        void video.play().catch(() => {
          if (!cancelled) setIsPlaying(false);
        });
      }
    };

    const handleVideoError = () => {
      if (cancelled) return;
      window.clearTimeout(loadTimer);
      advanceFailoverRef.current("Playback error");
    };

    video.addEventListener("canplay", handleCanPlay);
    video.addEventListener("error", handleVideoError);

    if (/\.(mp4|webm|ogg)(\?|$)/i.test(resolvedUrl)) {
      video.src = resolvedUrl;
      video.load();
    } else {
      // hls.js is fetched only when a stream needs it, so the first page load
      // stays light on every other route.
      void (async () => {
        const { default: HlsPlayer } = await import("hls.js");
        if (cancelled) return;

        if (!HlsPlayer.isSupported()) {
          video.src = resolvedUrl;
          video.load();
          return;
        }

        const hls = new HlsPlayer({
          enableWorker: true,
          lowLatencyMode: true,
          backBufferLength: 30,
          manifestLoadingTimeOut: 6000,
          manifestLoadingMaxRetry: 0,
          levelLoadingMaxRetry: 1,
          fragLoadingMaxRetry: 1,
        });

        hlsRef.current = hls;

        hls.on(HlsPlayer.Events.MANIFEST_PARSED, (_, data) => {
          if (cancelled) return;
          const levels: QualityLevelOption[] = data.levels
            .map((lvl, idx) => ({
              index: idx,
              label: lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)}kbps`,
            }))
            .filter((item, idx, arr) => arr.findIndex((x) => x.label === item.label) === idx);
          setQualityLevels(levels);
        });

        hls.on(HlsPlayer.Events.ERROR, (_, data) => {
          if (cancelled || !data.fatal) return;
          window.clearTimeout(loadTimer);
          if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 1) {
            mediaRecoveries += 1;
            hls.recoverMediaError();
            return;
          }
          hls.destroy();
          hlsRef.current = null;
          advanceFailoverRef.current("Source offline");
        });

        hls.loadSource(resolvedUrl);
        hls.attachMedia(video);
      })().catch(() => {
        if (!cancelled) advanceFailoverRef.current("Player unavailable");
      });
    }

    return () => {
      cancelled = true;
      window.clearTimeout(loadTimer);
      video.removeEventListener("canplay", handleCanPlay);
      video.removeEventListener("error", handleVideoError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [resolvedUrl, retryNonce, isOffline]);

  // All mirrors failed: count down in the on-screen notice, then move on.
  useEffect(() => {
    if (!isOffline) return;

    const tick = window.setInterval(() => {
      setAutoAdvanceIn((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => window.clearInterval(tick);
  }, [isOffline]);

  useEffect(() => {
    if (!isOffline || autoAdvanceIn > 0) return;
    onNextChannelRef.current();
  }, [isOffline, autoAdvanceIn]);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const armHideTimer = useCallback(() => {
    clearHideTimer();
    if (!controlsCanHideRef.current) return;
    hideTimerRef.current = window.setTimeout(() => {
      setControlsIdle(true);
    }, CONTROLS_HIDE_DELAY);
  }, [clearHideTimer]);

  // Hide the control bar and the top channel bar while the stream plays.
  useEffect(() => {
    controlsCanHideRef.current = canAutoHide;

    if (!canAutoHide) {
      clearHideTimer();
      return;
    }

    armHideTimer();
    return clearHideTimer;
  }, [canAutoHide, armHideTimer, clearHideTimer]);

  useEffect(() => clearHideTimer, [clearHideTimer]);

  const handlePlayerActivity = useCallback(() => {
    setControlsIdle(false);
    armHideTimer();
  }, [armHideTimer]);

  const handlePointerDown = useCallback(() => {
    suppressClickRef.current = !controlsVisible;
    handlePlayerActivity();
  }, [controlsVisible, handlePlayerActivity]);

  const togglePlayPause = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    } else {
      video.pause();
      setIsPlaying(false);
      setControlsIdle(false);
    }
  }, []);

  const handleVideoClick = useCallback(() => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    togglePlayPause();
  }, [togglePlayPause]);

  const toggleMute = useCallback(() => {
    const next = togglePlayerMute(videoRef.current, isMuted, volume, lastAudibleVolumeRef.current);
    setIsMuted(next.muted);
    setVolume(next.volume);
  }, [isMuted, volume]);

  const handleVolumeChange = useCallback((nextVal: number) => {
    const video = videoRef.current;
    if (!video) return false;
    try {
      video.volume = Math.max(0, Math.min(1, nextVal));
      if (Math.abs(video.volume - nextVal) > 0.01) return false;
      video.muted = nextVal === 0;
      if (video.volume > 0) lastAudibleVolumeRef.current = video.volume;
      setVolume(video.volume);
      setIsMuted(video.muted);
      return true;
    } catch {
      // Some mobile browsers reserve volume control for hardware buttons.
      return false;
    }
  }, []);

  const showGestureFeedback = (message: string) => {
    setGestureFeedback(message);
    window.clearTimeout(gestureTimerRef.current);
    gestureTimerRef.current = window.setTimeout(() => setGestureFeedback(null), 1000);
  };

  const startGesture = (event: ReactPointerEvent<HTMLVideoElement>) => {
    if (!isFullscreen || phase !== "playing" || event.pointerType !== "touch" || !event.isPrimary) {
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const rotated = window.matchMedia("(pointer: coarse) and (orientation: portrait)").matches;
    const start = playerGesturePoint(event.clientX, event.clientY, bounds, rotated);
    const kind = start.x < 0.5 ? "brightness" : "volume";
    gestureRef.current = {
      id: event.pointerId,
      bounds,
      rotated,
      start,
      kind,
      level: kind === "brightness" ? brightness : isMuted ? 0 : volume,
      active: false,
    };
  };

  const moveGesture = (event: ReactPointerEvent<HTMLVideoElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || event.pointerId !== gesture.id) return;
    const { bounds, rotated, start, kind } = gesture;
    const point = playerGesturePoint(event.clientX, event.clientY, bounds, rotated);
    const dx = Math.abs(point.x - start.x) * (rotated ? bounds.height : bounds.width);
    const dy = Math.abs(point.y - start.y) * (rotated ? bounds.width : bounds.height);

    if (!gesture.active) {
      if (Math.max(dx, dy) < 12) return;
      suppressClickRef.current = true;
      if (dx >= dy) {
        gestureRef.current = null;
        return;
      }
      gesture.active = true;
    }

    const level = playerGestureLevel(gesture.level, start.y, point.y);
    if (kind === "brightness") {
      setBrightness(level);
      showGestureFeedback(`Video brightness ${Math.round(level * 100)}%`);
    } else if (handleVolumeChange(level)) {
      showGestureFeedback(`Volume ${Math.round(level * 100)}%`);
    } else {
      showGestureFeedback("Use your device volume buttons");
    }
  };

  const endGesture = (event: ReactPointerEvent<HTMLVideoElement>) => {
    if (gestureRef.current?.id === event.pointerId) gestureRef.current = null;
  };

  const releaseOrientation = useCallback(() => {
    if (!orientationLockedRef.current) return;
    orientationLockedRef.current = false;
    screen.orientation?.unlock?.();
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el || fullscreenPendingRef.current) return;

    if (fullscreenMode === "fallback") {
      setFullscreenMode(null);
      return;
    }

    fullscreenPendingRef.current = true;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
        return;
      }

      if (!document.fullscreenEnabled || !el.requestFullscreen) {
        setFullscreenMode("fallback");
        return;
      }
      try {
        await el.requestFullscreen();
      } catch {
        setFullscreenMode("fallback");
        return;
      }
      if (document.fullscreenElement !== el) return;
      setFullscreenMode("native");

      const orientation: LockableOrientation | undefined = screen.orientation;
      if (isTouchLayout() && orientation?.lock) {
        // The surface rotates itself in portrait if the browser denies locking.
        void orientation
          .lock("landscape")
          .then(() => {
            orientationLockedRef.current = true;
            if (document.fullscreenElement !== el) releaseOrientation();
          })
          .catch(() => {});
      }
    } catch {
      // A rejected exit leaves the browser's fullscreen state unchanged.
    } finally {
      fullscreenPendingRef.current = false;
    }
  }, [fullscreenMode, releaseOrientation]);

  const togglePiP = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore unsupported PiP
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    const onFsChange = () => {
      if (el && document.fullscreenElement === el) {
        setFullscreenMode("native");
      } else {
        setFullscreenMode((mode) => (mode === "native" ? null : mode));
        releaseOrientation();
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      releaseOrientation();
      window.clearTimeout(gestureTimerRef.current);
    };
  }, [releaseOrientation]);

  useEffect(() => {
    if (fullscreenMode !== "fallback") return;
    const previousFocus = document.activeElement;
    fullscreenButtonRef.current?.focus({ preventScroll: true });
    const trapTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = Array.from(
        containerRef.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled)"
        ) ?? []
      ).filter((item) => item.getClientRects().length > 0);
      const activeIndex = items.findIndex((item) => item === document.activeElement);
      if (
        activeIndex === -1 ||
        (event.shiftKey ? activeIndex === 0 : activeIndex === items.length - 1)
      ) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    };
    document.addEventListener("keydown", trapTab);
    return () => {
      document.removeEventListener("keydown", trapTab);
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
    };
  }, [fullscreenMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Dismiss the open control first; Escape should not also exit fullscreen.
      if (e.key === "Escape" && (showQualityMenu || showVolumeMenu || showStreamMenu)) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const inPlayer = Boolean(target && containerRef.current?.contains(target));
      const action = playerShortcut(e.key, {
        inPlayer,
        editable: Boolean(
          target &&
          (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)
        ),
        menu: Boolean(target?.closest('[role="menu"]') || (inPlayer && showQualityMenu)),
        button: Boolean(target?.closest("button")),
        link: Boolean(target?.closest("a")),
        otherDialog: Boolean(target?.closest('[role="dialog"], dialog') && !inPlayer),
        fallbackFullscreen: fullscreenMode === "fallback",
        modified: e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing,
        repeat: e.repeat,
      });
      if (!action) return;
      e.preventDefault();
      handlePlayerActivity();

      switch (action) {
        case "exit":
        case "fullscreen":
          void toggleFullscreen();
          break;
        case "play":
          togglePlayPause();
          break;
        case "mute":
          toggleMute();
          break;
        case "theater":
          onToggleTheater();
          break;
        case "previous":
          onPrevChannel();
          break;
        case "next":
          onNextChannel();
          break;
        case "volumeUp":
        case "volumeDown": {
          const change = action === "volumeUp" ? 0.1 : -0.1;
          const next =
            Math.round(Math.max(0, Math.min(1, (isMuted ? 0 : volume) + change)) * 100) / 100;
          if (handleVolumeChange(next)) {
            showGestureFeedback(`Volume ${Math.round(next * 100)}%`);
          } else {
            showGestureFeedback("Use your device volume buttons");
          }
          break;
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    togglePlayPause,
    toggleMute,
    toggleFullscreen,
    onToggleTheater,
    handlePlayerActivity,
    fullscreenMode,
    handleVolumeChange,
    isMuted,
    volume,
    onPrevChannel,
    onNextChannel,
    showQualityMenu,
    showVolumeMenu,
    showStreamMenu,
  ]);

  // Scrolling collapses the description bar, so an open source menu closes
  // with it instead of floating over the channel grid.
  useEffect(() => {
    if (!showStreamMenu) return;
    const onScroll = () => setShowStreamMenu(false);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [showStreamMenu]);

  // Close the stream menu on outside click or Escape.
  useEffect(() => {
    if (!showStreamMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (streamMenuRef.current && !streamMenuRef.current.contains(event.target as Node)) {
        setShowStreamMenu(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowStreamMenu(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showStreamMenu]);

  // Keep the touch volume slider open while adjusting it and close it on dismissal.
  useEffect(() => {
    if (!showVolumeMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("[data-volume-wrap]")) {
        setShowVolumeMenu(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowVolumeMenu(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showVolumeMenu]);

  // Close the quality menu on outside click, Escape, or a page scroll.
  useEffect(() => {
    if (!showQualityMenu) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest("[data-quality-wrap]")) return;
      setShowQualityMenu(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowQualityMenu(false);
    };
    const onScroll = () => setShowQualityMenu(false);

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
    };
  }, [showQualityMenu]);

  const handleSelectMirror = (idx: number) => {
    const pageProto = typeof window !== "undefined" ? window.location.protocol : "http:";
    const target = channel.streams[idx];
    setFailedIndices((prev) => prev.filter((i) => i !== idx));
    setUseProxy(
      shouldPreferProxy(target?.url ?? "", pageProto, proxyMode, target?.proxyRecommended)
    );
    setStreamIndex(idx);
    setPhase("loading");
    setStatusMessage(`Switching to ${target?.label ?? `Mirror ${idx + 1}`}...`);
    setRetryNonce((n) => n + 1);
    setShowStreamMenu(false);
  };

  const handleCycleProxyMode = () => {
    const nextMode: ProxyMode =
      proxyMode === "auto" ? "proxy" : proxyMode === "proxy" ? "direct" : "auto";
    const pageProto = typeof window !== "undefined" ? window.location.protocol : "http:";
    const nextUseProxy = shouldPreferProxy(
      activeStream?.url ?? "",
      pageProto,
      nextMode,
      activeStream?.proxyRecommended
    );
    setProxyMode(nextMode);
    setUseProxy(nextUseProxy);
    setFailedIndices([]);
    setPhase("loading");
    setStatusMessage(
      nextUseProxy
        ? `Routing ${channel.name} through KiraProxy Relay...`
        : `Connecting directly to ${channel.name}...`
    );
    setRetryNonce((n) => n + 1);
    setShowStreamMenu(false);
  };

  const handleSelectQuality = (levelIndex: number) => {
    setSelectedLevel(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
    setShowQualityMenu(false);
  };

  const handleCopyUrl = async () => {
    if (!activeStream?.url) return;
    const url = activeStream.url;
    let copied = false;

    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      const field = document.createElement("textarea");
      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      field.remove();
    }

    if (!copied) return;
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2000);
  };

  const proxyStateLabel =
    proxyMode === "proxy" ? "Proxy On" : proxyMode === "direct" ? "Proxy Off" : "Proxy Auto";

  return (
    <section
      className={`${styles.playerSection} ${theaterMode ? styles.sectionTheater : ""} ${
        pinned ? styles.sectionPinned : ""
      }`}
      aria-label="Live video player"
    >
      <div
        ref={containerRef}
        className={`${styles.viewport} ${
          !controlsVisible && phase === "playing" ? styles.cursorHidden : ""
        }`}
        data-testid="video-player-stage"
        tabIndex={0}
        role="group"
        aria-label="Video player. Use arrow keys to change channel or volume."
        data-expanded={fullscreenMode ?? undefined}
        data-phase={phase}
        data-proxy={useProxy ? "on" : "off"}
      >
        <div
          className={styles.surface}
          role={fullscreenMode === "fallback" ? "dialog" : undefined}
          aria-modal={fullscreenMode === "fallback" ? true : undefined}
          aria-label={fullscreenMode === "fallback" ? "Fullscreen video player" : undefined}
          onPointerMove={(event) => {
            if (event.pointerType !== "touch") handlePlayerActivity();
          }}
          onPointerDownCapture={handlePointerDown}
          onFocus={handlePlayerActivity}
        >
          <video
            ref={videoRef}
            className={`${styles.video} ${isFullscreen && fillVideo ? styles.videoFill : ""}`}
            style={
              brightness === 1 ? undefined : { filter: `brightness(${0.2 + brightness * 0.8})` }
            }
            onPointerDown={startGesture}
            onPointerMove={moveGesture}
            onPointerUp={endGesture}
            onPointerCancel={endGesture}
            onLostPointerCapture={endGesture}
            playsInline
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onClick={handleVideoClick}
            aria-label={`Playing ${channel.name}`}
          />

          {phase !== "playing" && (
            <div className={styles.stateOverlay}>
              <Image
                src="/images/broadcast_standby_backdrop.jpg"
                alt="Broadcast studio standby"
                fill
                sizes="(max-width: 960px) 100vw, 70vw"
                priority
                referrerPolicy="no-referrer"
                className={styles.backdropImg}
              />
              <div className={styles.backdropScrim} />

              <div
                className={`${styles.stateCard} ${phase === "offline" ? styles.stateCardOffline : ""}`}
              >
                {phase !== "offline" && (
                  <>
                    <ChannelIcon
                      callsign={channel.callsign}
                      name={channel.name}
                      brandColors={channel.brandColors}
                      logo={channel.logo}
                      category={channel.category}
                      size="lg"
                      statusDot={healthStatus}
                    />
                    <h2 className={styles.stateTitle}>{channel.name}</h2>

                    <div className={styles.stateMeta}>
                      <span>{channel.category}</span>
                      <span className={styles.metaDivider} aria-hidden="true" />
                      <span>{channel.country}</span>
                      <span className={styles.metaDivider} aria-hidden="true" />
                      <span>{channel.quality}</span>
                    </div>
                  </>
                )}

                <div
                  className={`${styles.stateStatus} ${phase === "offline" ? styles.stateStatusOffline : ""}`}
                  role="status"
                  aria-live="polite"
                >
                  {phase !== "offline" && (
                    <RefreshCw size={16} className={styles.spinIcon} aria-hidden="true" />
                  )}
                  <span>{phase === "offline" ? offlineMessage : statusMessage}</span>
                </div>
              </div>
            </div>
          )}

          {phase === "playing" || phase === "failover" ? (
            <div className={`${styles.osdTop} ${!controlsVisible ? styles.osdHidden : ""}`}>
              <div className={styles.osdChannel}>
                <span
                  className={`${styles.liveBadge} ${
                    phase === "failover" ? styles.liveBadgeWarn : ""
                  }`}
                >
                  <span className={styles.liveDot} aria-hidden="true" />
                  {phase === "playing" ? "LIVE" : "SWITCHING"}
                </span>
                <span className={styles.osdName}>{channel.name}</span>
                <span className={styles.osdDivider} aria-hidden="true">
                  ·
                </span>
                <span className={styles.osdMeta}>{activeStream?.quality ?? channel.quality}</span>
              </div>
              {phase === "failover" && (
                <div className={styles.failoverNotice} role="status">
                  {statusMessage}
                </div>
              )}
            </div>
          ) : null}

          {gestureFeedback && (
            <div className={styles.gestureFeedback} role="status">
              {gestureFeedback}
            </div>
          )}

          <div className={`${styles.controls} ${!controlsVisible ? styles.controlsHidden : ""}`}>
            {phase === "playing" ? (
              <div className={styles.controlsLeft}>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className={styles.iconBtn}
                  aria-label={isPlaying ? "Pause stream" : "Play stream"}
                >
                  {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                </button>

                <button
                  type="button"
                  onClick={onPrevChannel}
                  className={styles.iconBtn}
                  aria-label="Previous channel"
                >
                  <ChevronLeft size={18} />
                </button>

                <button
                  type="button"
                  onClick={onNextChannel}
                  className={styles.iconBtn}
                  aria-label="Next channel"
                >
                  <ChevronRight size={18} />
                </button>

                <div className={styles.volumeGroup} data-volume-wrap>
                  <button
                    type="button"
                    onClick={() => {
                      toggleMute();
                      if (
                        volumeSliderRef.current &&
                        window.getComputedStyle(volumeSliderRef.current).display === "none"
                      ) {
                        setShowVolumeMenu(true);
                      }
                    }}
                    className={styles.iconBtn}
                    aria-label={isMuted ? "Unmute" : "Mute"}
                    aria-expanded={showVolumeMenu || undefined}
                    title="Mute or unmute; adjust volume with the slider"
                  >
                    {isMuted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
                  </button>
                  {showVolumeMenu && (
                    <label className={styles.volumePopover}>
                      <span>Volume</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={isMuted ? 0 : volume}
                        onChange={(e) => {
                          if (!handleVolumeChange(parseFloat(e.target.value))) {
                            showGestureFeedback("Use your device volume buttons");
                          }
                        }}
                      />
                    </label>
                  )}
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                    className={styles.volumeSlider}
                    ref={volumeSliderRef}
                    aria-label="Volume"
                  />
                </div>
              </div>
            ) : (
              <div />
            )}

            <div className={styles.controlsRight}>
              {phase === "playing" && qualityLevels.length > 0 && (
                <div className={styles.qualityWrap} data-quality-wrap>
                  <button
                    type="button"
                    onClick={() => setShowQualityMenu((v) => !v)}
                    className={`${styles.textBtn} ${styles.qualityBtn}`}
                    aria-haspopup="menu"
                    aria-expanded={showQualityMenu}
                    aria-label="Select video resolution"
                  >
                    <Settings2 size={15} aria-hidden="true" />
                    <span>
                      {selectedLevel === -1
                        ? "Auto"
                        : (qualityLevels.find((q) => q.index === selectedLevel)?.label ?? "Auto")}
                    </span>
                  </button>
                </div>
              )}

              {phase === "playing" && (
                <button
                  type="button"
                  onClick={togglePiP}
                  className={`${styles.iconBtn} ${styles.pipBtn}`}
                  aria-label="Picture in Picture"
                >
                  <PictureInPicture2 size={17} />
                </button>
              )}

              <button
                type="button"
                onClick={onToggleTheater}
                className={`${styles.iconBtn} ${styles.theaterBtn} ${theaterMode ? styles.iconBtnActive : ""}`}
                aria-label={theaterMode ? "Exit theater mode" : "Theater mode"}
              >
                <RectangleHorizontal size={18} />
              </button>

              {isFullscreen && (
                <button
                  type="button"
                  className={styles.textBtn}
                  aria-label="Fill screen by cropping video"
                  aria-pressed={fillVideo}
                  onClick={() => setFillVideo((value) => !value)}
                >
                  {fillVideo ? "Fill" : "Fit"}
                </button>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                ref={fullscreenButtonRef}
                className={styles.iconBtn}
                aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              >
                {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
              </button>
            </div>
          </div>

          {showQualityMenu && qualityLevels.length > 0 && (
            <div
              className={styles.qualityMenu}
              role="menu"
              aria-label="Video resolution"
              data-quality-wrap
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => handleSelectQuality(-1)}
                className={`${styles.qualityOption} ${selectedLevel === -1 ? styles.qualityActive : ""}`}
              >
                Auto
              </button>
              {qualityLevels.map((lvl) => (
                <button
                  key={lvl.index}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectQuality(lvl.index)}
                  className={`${styles.qualityOption} ${selectedLevel === lvl.index ? styles.qualityActive : ""}`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={`${styles.metaBar} ${pinned ? styles.metaBarCompact : ""}`}>
        <div className={styles.channelIdentity}>
          <ChannelIcon
            callsign={channel.callsign}
            name={channel.name}
            brandColors={channel.brandColors}
            logo={channel.logo}
            category={channel.category}
            size="md"
            statusDot={healthStatus}
          />
          <div className={styles.channelInfo}>
            <h1 className={styles.channelTitle} data-testid="now-playing-title">
              {channel.name}
            </h1>
            <p className={styles.channelMeta}>
              <span>{channel.category}</span>
              <span aria-hidden="true">·</span>
              <span>{channel.country}</span>
            </p>
          </div>
        </div>

        <div
          className={`${styles.streamControls} ${pinned ? styles.streamControlsCompact : ""}`}
          ref={streamMenuRef}
        >
          <div className={styles.streamGroup}>
            <button
              type="button"
              className={`${styles.streamTrigger} ${showStreamMenu ? styles.streamTriggerOpen : ""}`}
              onClick={() => setShowStreamMenu((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={showStreamMenu}
              aria-label="Choose stream source"
              data-testid="stream-menu-trigger"
            >
              <List size={15} aria-hidden="true" />
              <span className={styles.streamTriggerText}>Source {streamIndex + 1}</span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`${styles.streamChevron} ${showStreamMenu ? styles.streamChevronOpen : ""}`}
              />
            </button>

            {showStreamMenu && (
              <div className={styles.streamMenu} role="menu" aria-label="Stream sources">
                <span className={styles.streamMenuLabel}>Sources</span>
                {channel.streams.map((src, idx) => {
                  const isSelected = idx === streamIndex;
                  const isFailed = failedIndices.includes(idx);
                  return (
                    <button
                      key={`${channel.id}-source-${idx}`}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isSelected}
                      onClick={() => handleSelectMirror(idx)}
                      className={`${styles.streamMenuItem} ${
                        isSelected ? styles.streamMenuItemActive : ""
                      } ${isFailed ? styles.streamMenuItemFailed : ""}`}
                      title={src.label}
                    >
                      <span>Source {idx + 1}</span>
                      {isFailed && <span className={styles.streamMenuMeta}>failed</span>}
                      {isSelected && (
                        <Check size={14} aria-hidden="true" className={styles.streamMenuCheck} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className={`${styles.quickActions} ${pinned ? styles.quickActionsCompact : ""}`}>
            <button
              type="button"
              onClick={handleCycleProxyMode}
              className={`${styles.actionBtn} ${useProxy ? styles.actionBtnProxy : ""}`}
              data-testid="proxy-mode-toggle"
              aria-label={`Switch proxy mode, currently ${proxyStateLabel}`}
              title="Switch between Auto proxy failover, forced KiraProxy relay, or direct stream"
            >
              <Shield size={14} aria-hidden="true" />
              <span>{proxyStateLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyUrl}
              className={`${styles.actionBtn} ${copiedUrl ? styles.actionBtnDone : ""}`}
              aria-label="Copy stream M3U8 link"
              title={activeStream?.url ?? "Copy the active stream link"}
              data-testid="copy-m3u8-btn"
            >
              {copiedUrl ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              <span>{copiedUrl ? "Copied" : "M3U8"}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
