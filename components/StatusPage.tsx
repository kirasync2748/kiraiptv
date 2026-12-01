"use client";

import type { ElementType } from "react";
import Link from "next/link";
import { AlertTriangle, Home, Info, Radio, RefreshCw, ServerCrash } from "lucide-react";
import styles from "@/app/styles/components/StatusPage.module.scss";

interface StatusPageProps {
  code: string;
  label: string;
  title: string;
  description: string;
  variant?: "not-found" | "error" | "server-error";
  onRetry?: () => void;
  /** Renders plain anchors instead of next/link (needed by global-error, which has no router). */
  standalone?: boolean;
}

export function StatusPage({
  code,
  label,
  title,
  description,
  variant = "not-found",
  onRetry,
  standalone = false,
}: StatusPageProps) {
  const LinkComponent: ElementType = standalone ? "a" : Link;
  const Icon =
    variant === "server-error" ? ServerCrash : variant === "error" ? AlertTriangle : Radio;

  return (
    <main id="main" className={`app-container ${styles.wrapper}`}>
      <section className={styles.panel} aria-labelledby="status-heading">
        <div className={styles.iconBox} aria-hidden="true">
          <Icon size={28} strokeWidth={1.9} />
        </div>

        <p className={styles.kicker}>
          <span>HTTP {code}</span>
          <span aria-hidden="true">·</span>
          <span>{label}</span>
        </p>

        <h1 id="status-heading" className={styles.title}>
          {title}
        </h1>

        <p className={styles.description}>{description}</p>

        <div className={styles.actions}>
          {onRetry && (
            <button type="button" onClick={onRetry} className={styles.primaryBtn}>
              <RefreshCw size={16} aria-hidden="true" />
              <span>Try Again</span>
            </button>
          )}

          <LinkComponent href="/" className={onRetry ? styles.secondaryBtn : styles.primaryBtn}>
            <Home size={16} aria-hidden="true" />
            <span>Back to Live TV</span>
          </LinkComponent>

          <LinkComponent href="/about" className={styles.secondaryBtn}>
            <Info size={16} aria-hidden="true" />
            <span>About KiraIPTV</span>
          </LinkComponent>
        </div>
      </section>
    </main>
  );
}
