"use client";

import { useEffect, useRef, useState } from "react";
import type { CoraResponse } from "@/src/types";

interface EditResponseDialogProps {
  response: CoraResponse;
  onClose: () => void;
  onSaved: () => void;
}

/** Title-only rename — covers fixing an auto-derived-from-filename title. Other fields aren't editable here yet. */
export function EditResponseDialog({ response, onClose, onSaved }: EditResponseDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(response.title);
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const el = dialogRef.current;
    if (el && !el.open) el.showModal();
  }, []);

  const canSubmit = title.trim().length > 0 && title.trim() !== response.title && status !== "saving";

  async function handleSubmit() {
    setStatus("saving");
    setErrorMessage("");
    try {
      const res = await fetch(`/api/responses/${response.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Failed to update response: ${res.status}`);
      onSaved();
      onClose();
    } catch (err) {
      console.error("Failed to update response:", err);
      setErrorMessage(err instanceof Error ? err.message : "Failed to save.");
      setStatus("error");
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="w-[min(90vw,420px)] rounded-lg border border-white/10 bg-surface/95 p-6 text-text backdrop-blur-sm"
      onCancel={onClose}
    >
      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Rename Response</h2>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
            className="rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
          />
        </label>

        {status === "error" && (
          <p className="text-xs" style={{ color: "var(--color-error)" }}>
            {errorMessage}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-white/10 px-4 py-2 text-sm text-muted hover:border-white/20"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="rounded bg-primary/80 px-4 py-2 text-sm font-medium text-text hover:bg-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            {status === "saving" ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
