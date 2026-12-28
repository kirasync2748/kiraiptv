export type PlayerShortcut =
  | "play"
  | "mute"
  | "fullscreen"
  | "theater"
  | "volumeUp"
  | "volumeDown"
  | "previous"
  | "next"
  | "exit";

export interface ShortcutContext {
  inPlayer: boolean;
  editable: boolean;
  menu: boolean;
  button: boolean;
  link: boolean;
  otherDialog: boolean;
  fallbackFullscreen: boolean;
  modified: boolean;
  repeat: boolean;
}

export function playerShortcut(key: string, context: ShortcutContext): PlayerShortcut | null {
  if (context.modified) return null;
  if (key === "Escape" && context.fallbackFullscreen) return "exit";
  if (context.editable || context.menu || context.link || context.otherDialog) return null;

  if (context.inPlayer) {
    if (key === "ArrowUp") return "volumeUp";
    if (key === "ArrowDown") return "volumeDown";
    if (key === "ArrowLeft") return context.repeat ? null : "previous";
    if (key === "ArrowRight") return context.repeat ? null : "next";
  }

  // A focused button retains its native Space activation.
  if (context.repeat || (context.button && (!context.inPlayer || key === " "))) return null;
  switch (key.toLowerCase()) {
    case " ":
    case "k":
      return "play";
    case "m":
      return "mute";
    case "f":
      return "fullscreen";
    case "t":
      return "theater";
    default:
      return null;
  }
}
