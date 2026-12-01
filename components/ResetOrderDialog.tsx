"use client";

import { useEffect, useRef } from "react";
import { RotateCcw } from "lucide-react";
import styles from "@/app/styles/components/ResetOrderDialog.module.scss";

interface ResetOrderDialogProps {
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResetOrderDialog({ isOpen, onCancel, onConfirm }: ResetOrderDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="reset-order-title"
      aria-describedby="reset-order-description"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div className={styles.content}>
        <span className={styles.iconWrap} aria-hidden="true">
          <RotateCcw size={19} />
        </span>
        <h2 className={styles.title} id="reset-order-title">
          Reset channel order?
        </h2>
        <p className={styles.description} id="reset-order-description">
          You&apos;ll lose your custom channel order and return to the default list. Do you want to
          continue?
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.cancelButton} onClick={onCancel} autoFocus>
            Keep my order
          </button>
          <button type="button" className={styles.confirmButton} onClick={onConfirm}>
            Reset order
          </button>
        </div>
      </div>
    </dialog>
  );
}
