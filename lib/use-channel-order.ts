"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  CHANNEL_ORDER_STORAGE_KEY,
  moveChannelId,
  normalizeChannelOrder,
  orderChannels,
} from "./channel-order";

interface UseChannelOrderResult<T> {
  orderedChannels: T[];
  isReady: boolean;
  hasCustomOrder: boolean;
  moveChannel: (sourceId: string, targetId: string) => void;
  resetOrder: () => void;
}

let cachedOrder: string[] | null = null;
let cacheLoaded = false;
let storageListenerAttached = false;
const listeners = new Set<() => void>();

function parseStoredOrder(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return null;
  }
}

function getOrderSnapshot(): string[] | null {
  if (!cacheLoaded) {
    cacheLoaded = true;
    try {
      cachedOrder = parseStoredOrder(window.localStorage.getItem(CHANNEL_ORDER_STORAGE_KEY));
    } catch {
      cachedOrder = null;
    }
  }
  return cachedOrder;
}

function getServerOrderSnapshot(): string[] | null {
  return null;
}

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  if (!storageListenerAttached && typeof window !== "undefined") {
    storageListenerAttached = true;
    window.addEventListener("storage", (event) => {
      if (event.key !== CHANNEL_ORDER_STORAGE_KEY) return;
      cacheLoaded = true;
      cachedOrder = parseStoredOrder(event.newValue);
      notifyListeners();
    });
  }

  return () => {
    listeners.delete(listener);
  };
}

function writeOrder(order: string[] | null) {
  cacheLoaded = true;
  cachedOrder = order;
  try {
    if (order) {
      window.localStorage.setItem(CHANNEL_ORDER_STORAGE_KEY, JSON.stringify(order));
    } else {
      window.localStorage.removeItem(CHANNEL_ORDER_STORAGE_KEY);
    }
  } catch {
    // Storage can be unavailable in private browsing; the in-memory order still works.
  }
  notifyListeners();
}

const noopSubscribe = () => () => {};
const getClientReady = () => true;
const getServerReady = () => false;

/**
 * Keeps a visitor's personal channel order in localStorage.
 * The catalog order stays authoritative for ids the saved order does not know.
 */
export function useChannelOrder<T extends { id: string }>(channels: T[]): UseChannelOrderResult<T> {
  const savedOrder = useSyncExternalStore(subscribe, getOrderSnapshot, getServerOrderSnapshot);
  const isReady = useSyncExternalStore(noopSubscribe, getClientReady, getServerReady);

  const channelIds = useMemo(() => channels.map((channel) => channel.id), [channels]);
  const order = useMemo(
    () => normalizeChannelOrder(channelIds, savedOrder),
    [channelIds, savedOrder]
  );
  const orderedChannels = useMemo(() => orderChannels(channels, order), [channels, order]);

  const moveChannel = useCallback(
    (sourceId: string, targetId: string) => {
      writeOrder(moveChannelId(normalizeChannelOrder(channelIds, savedOrder), sourceId, targetId));
    },
    [channelIds, savedOrder]
  );

  const resetOrder = useCallback(() => {
    writeOrder(null);
  }, []);

  return {
    orderedChannels,
    isReady,
    hasCustomOrder: savedOrder !== null,
    moveChannel,
    resetOrder,
  };
}
