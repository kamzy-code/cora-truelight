"use client";

import { useEffect, useRef, useState } from "react";
import type { Conversation, ResponseCategory } from "@/src/types";

const CATEGORIES: ResponseCategory[] = [
  "general",
  "introduction",
  "conference",
  "create",
  "speaker",
  "session",
  "announcement",
  "audience-engagement",
  "entertainment",
  "transitions",
  "closing",
];

interface EditConversationDialogProps {
  conversation: Conversation;
  onClose: () => void;
  onSaved: () => void;
}

/** Metadata-only edit (title/description/category) — parts are managed separately via "+ Add" and per-row delete. */
export function EditConversationDialog({ conversation, onClose, onSaved }: EditConversationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(conversation.title);
  const [description, setDescription] = useState(conversation.description ?? "");
  const [category, setCategory] = useState<ResponseCategory>(conversation.category);
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const el = dialogRef.current;
    if (el && !el.open) el.showModal();
  }, []);

  const canSubmit = title.trim().length > 0 && status !== "saving";

  async function handleSubmit() {
    setStatus("saving");
    setErrorMessage("");
    try {
      const res = await fetch(`/api/conversations/${conversation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Failed to update conversation: ${res.status}`);
      onSaved();
      onClose();
    } catch (err) {
      console.error("Failed to update conversation:", err);
      setErrorMessage(err instanceof Error ? err.message : "Failed to save.");
      setStatus("error");
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="w-[min(90vw,480px)] rounded-lg border border-white/10 bg-surface/95 p-6 text-text backdrop-blur-sm"
      onCancel={onClose}
    >
      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Edit Conversation</h2>

        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              className="rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Description (optional)
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ResponseCategory)}
              className="rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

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
            {status === "saving" ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
