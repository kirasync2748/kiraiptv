// Public destinations rendered as icon links in the site footer.
// An empty href hides that icon. Discord and Telegram point at "#" until their
// real invite URLs are added.
export type SocialLinkId = "github" | "discord" | "telegram";

export interface SocialLink {
  id: SocialLinkId;
  label: string;
  href: string;
}

// The master playlist published by the channel collector, offered on /playlist
// for copying or downloading.
export const PLAYLIST_NAME = "KiraIPTV Master Playlist";
export const PLAYLIST_RAW_URL =
  "https://raw.githubusercontent.com/kirasync2748/kiraiptv/refs/heads/main/channels/master.m3u";
export const PLAYLIST_FILE_NAME = "kiraiptv-master.m3u";

export const SOCIAL_LINKS: SocialLink[] = [
  {
    id: "github",
    label: "GitHub",
    href: "https://github.com/kirasync2748/kiraiptv",
  },
  {
    id: "discord",
    label: "Discord",
    href: "#",
  },
  {
    id: "telegram",
    label: "Telegram",
    href: "#",
  },
];
