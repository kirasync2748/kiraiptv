"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";
import styles from "@/app/styles/components/InstallPrompt.module.scss";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export function InstallPrompt() {
  const [isOpen, setIsOpen] = useState(false);
  const [isIOS] = useState(
    () =>
      typeof navigator !== "undefined" &&
      (/iPad|iPhone|iPod/.test(navigator.platform) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))
  );
  const [canInstall, setCanInstall] = useState(false);
  const [isInstalled, setIsInstalled] = useState(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        ("standalone" in navigator &&
          Boolean((navigator as Navigator & { standalone?: boolean }).standalone)))
  );
  const deferredPrompt = useRef<InstallPromptEvent | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);

  const closePrompt = useCallback(() => {
    setIsOpen(false);
  }, []);

  useEffect(() => {
    if (isInstalled) return;

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPrompt.current = event as InstallPromptEvent;
      setCanInstall(true);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setIsOpen(false);
      deferredPrompt.current = null;
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);

    const timer = window.setTimeout(() => setIsOpen(true), 15_000);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.clearTimeout(timer);
    };
  }, [isInstalled]);

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePrompt();
      if (event.key === "Tab" && dialog) {
        const focusable = dialog.querySelectorAll<HTMLElement>("button:not(:disabled)");
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [isOpen, closePrompt]);

  const install = async () => {
    const promptEvent = deferredPrompt.current;
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    deferredPrompt.current = null;
    setCanInstall(false);
    if (choice.outcome === "accepted") setIsOpen(false);
    else closePrompt();
  };

  if (!isOpen || isInstalled) return null;

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closePrompt();
      }}
    >
      <section
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-prompt-title"
        aria-describedby="install-prompt-description"
        tabIndex={-1}
      >
        <button
          className={styles.close}
          type="button"
          onClick={closePrompt}
          aria-label="Close install prompt"
        >
          <X size={18} aria-hidden="true" />
        </button>
        <div className={styles.icon} aria-hidden="true">
          <Smartphone size={26} strokeWidth={1.8} />
        </div>
        <p className={styles.eyebrow}>KiraIPTV, ready when you are</p>
        <h2 id="install-prompt-title">Take your channels with you</h2>
        <p id="install-prompt-description" className={styles.description}>
          Add KiraIPTV to your home screen for a cleaner, app-like way to watch.
        </p>
        {isIOS ? (
          <p className={styles.instructions}>
            Tap the <Share className={styles.inlineIcon} size={16} aria-hidden="true" /> Share
            button, then choose <strong>Add to Home Screen</strong>.
          </p>
        ) : canInstall ? (
          <button className={styles.installButton} type="button" onClick={install}>
            <Download size={17} aria-hidden="true" />
            Install app
          </button>
        ) : (
          <p className={styles.instructions}>
            Open your browser menu and choose <strong>Install app</strong> or{" "}
            <strong>Add to Home Screen</strong>.
          </p>
        )}
        <button className={styles.laterButton} type="button" onClick={closePrompt}>
          Maybe later
        </button>
      </section>
    </div>
  );
}
