export const CHANNEL_ORDER_STORAGE_KEY = "kira.channel-order.v1";

/**
 * Merges a saved channel order with the live catalog.
 * Unknown ids are dropped, duplicates are removed, and any channel missing
 * from the saved order keeps its catalog position at the end.
 */
export function normalizeChannelOrder(
  channelIds: readonly string[],
  savedOrder: readonly string[] | null | undefined
): string[] {
  if (!savedOrder?.length) {
    return [...channelIds];
  }

  const known = new Set(channelIds);
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const id of savedOrder) {
    if (known.has(id) && !seen.has(id)) {
      ordered.push(id);
      seen.add(id);
    }
  }

  for (const id of channelIds) {
    if (!seen.has(id)) {
      ordered.push(id);
    }
  }

  return ordered;
}

/** Moves `sourceId` into the slot currently held by `targetId`. */
export function moveChannelId(
  order: readonly string[],
  sourceId: string,
  targetId: string
): string[] {
  if (sourceId === targetId) {
    return [...order];
  }

  const from = order.indexOf(sourceId);
  const to = order.indexOf(targetId);
  if (from === -1 || to === -1) {
    return [...order];
  }

  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, sourceId);
  return next;
}

/** Applies an id order to a channel list without losing unknown entries. */
export function orderChannels<T extends { id: string }>(
  channels: readonly T[],
  order: readonly string[]
): T[] {
  const remaining = new Map(channels.map((channel) => [channel.id, channel]));
  const ordered: T[] = [];

  for (const id of order) {
    const channel = remaining.get(id);
    if (channel) {
      ordered.push(channel);
      remaining.delete(id);
    }
  }

  for (const channel of channels) {
    if (remaining.has(channel.id)) {
      ordered.push(channel);
    }
  }

  return ordered;
}
