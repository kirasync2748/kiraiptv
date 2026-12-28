type VolumeElement = Pick<HTMLMediaElement, "volume" | "muted">;

export function togglePlayerMute(
  video: VolumeElement | null,
  muted: boolean,
  volume: number,
  lastAudibleVolume: number
): { muted: boolean; volume: number } {
  const nextMuted = !muted;
  let nextVolume = volume;

  if (!nextMuted && volume === 0 && video) {
    try {
      video.volume = lastAudibleVolume;
      nextVolume = video.volume;
    } catch {
      // Some devices only allow volume changes with hardware buttons.
    }
  }

  if (video) video.muted = nextMuted;
  return { muted: nextMuted, volume: nextVolume };
}
