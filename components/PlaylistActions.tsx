"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Loader2 } from "lucide-react";
import styles from "@/app/styles/pages/PlaylistPage.module.scss";

interface PlaylistActionsProps {
  url: string;
  fileName: string;
}

type CopyState = "idle" | "copied" | "error";
type DownloadState = "idle" | "busy" | "error";

// execCommand keeps copy working where the async clipboard API is blocked
// (older browsers, permission denied, non-secure origins).
function copyWithSelection(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.append(field);
  field.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  field.remove();
  return copied;
}

export function PlaylistActions({ url, fileName }: PlaylistActionsProps) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const [downloadState, setDownloadState] = useState<DownloadState>("idle");
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const handleCopy = useCallback(async () => {
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      copied = copyWithSelection(url);
    }
    setCopyState(copied ? "copied" : "error");
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyState("idle"), 2400);
  }, [url]);

  const handleDownload = useCallback(async () => {
    setDownloadState("busy");
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error(`Playlist request failed: ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
      setDownloadState("idle");
    } catch {
      setDownloadState("error");
    }
  }, [fileName, url]);

  const copyLabel =
    copyState === "copied" ? "Copied" : copyState === "error" ? "Copy failed" : "Copy link";

  return (
    <div className={styles.actions}>
      <div className={styles.urlField}>
        <code className={styles.urlText}>{url}</code>
        <button
          type="button"
          onClick={handleCopy}
          className={`${styles.copyBtn} ${copyState === "copied" ? styles.copyBtnDone : ""}`}
          aria-label="Copy the playlist link"
          data-testid="playlist-copy"
        >
          {copyState === "copied" ? (
            <Check size={15} aria-hidden="true" />
          ) : (
            <Copy size={15} aria-hidden="true" />
          )}
          <span>{copyLabel}</span>
        </button>
      </div>

      <div className={styles.buttonRow}>
        <button
          type="button"
          onClick={handleDownload}
          className={styles.primaryBtn}
          disabled={downloadState === "busy"}
          data-testid="playlist-download"
        >
          {downloadState === "busy" ? (
            <Loader2 size={16} aria-hidden="true" className={styles.spin} />
          ) : (
            <Download size={16} aria-hidden="true" />
          )}
          <span>{downloadState === "busy" ? "Preparing file…" : "Download .m3u"}</span>
        </button>

        <a
          href={url}
          className={styles.ghostBtn}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="playlist-raw-link"
        >
          Open raw file
        </a>
      </div>

      <p className={styles.status} role="status" aria-live="polite">
        {copyState === "copied" && "Link copied to the clipboard."}
        {copyState === "error" && "Copy was blocked — select the link and copy it manually."}
        {downloadState === "error" && "The download was blocked — open the raw file instead."}
      </p>
    </div>
  );
}
