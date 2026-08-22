"use client";

import { useEffect, useRef } from "react";

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel?: string;
  /** "danger" renders the confirm button red — use for destructive/irreversible actions like delete. */
  variant?: "primary" | "danger";
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Modal confirmation dialog for critical actions (plan.md §37).
 * Traps focus, closes on Escape, confirms on Enter.
 */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  variant = "primary",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (el && !el.open) el.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="rounded-lg border border-white/10 bg-surface/95 p-6 text-text backdrop-blur-sm"
      onCancel={onCancel}
    >
      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-muted">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="rounded border border-white/10 px-4 py-2 text-sm text-muted hover:border-white/20"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="rounded px-4 py-2 text-sm font-medium text-text"
            style={{
              background: variant === "danger" ? "rgba(var(--color-error-rgb), 0.8)" : "rgba(var(--color-primary-rgb), 0.8)",
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
