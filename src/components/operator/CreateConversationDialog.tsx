"use client";

import { useEffect, useRef, useState } from "react";
import { AudioFilePicker } from "@/src/components/operator/AudioFilePicker";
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

interface CreateConversationDialogProps {
  /** Present -> "add parts to an existing conversation" mode. Absent -> "create a new conversation" mode. */
  existingConversation?: Conversation;
  /** Current part count of existingConversation, so new parts continue the ordering instead of restarting at 1. */
  existingPartsCount?: number;
  onClose: () => void;
  /** Called after a successful save so the caller can refresh the library. */
  onSaved: () => void;
}

/** "hello-world.mp3" -> "Hello World" — the default part title when creating from a picked file; nothing else edits titles yet. */
function titleFromFilename(url: string): string {
  const base = url.split("/").pop() ?? url;
  const withoutExt = base.replace(/\.[^./]+$/, "");
  return withoutExt
    .replace(/[-_]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Creates a new conversation (title/description/category) or adds parts to
 * an existing one, in both cases picking audio already sitting in
 * public/audio via AudioFilePicker rather than uploading anything — parts
 * are created with sequential `order`, continuing from `existingPartsCount`
 * when adding to a conversation that already has parts.
 */
export function CreateConversationDialog({
  existingConversation,
  existingPartsCount = 0,
  onClose,
  onSaved,
}: CreateConversationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ResponseCategory>("general");
  const [selectedUrls, setSelectedUrls] = useState<string[]>([]);
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const el = dialogRef.current;
    if (el && !el.open) el.showModal();
  }, []);

  const isAddParts = Boolean(existingConversation);
  const canSubmit = selectedUrls.length > 0 && (isAddParts || title.trim().length > 0) && status !== "saving";

  async function handleSubmit() {
    setStatus("saving");
    setErrorMessage("");
    try {
      let conversationId: string;
      let partCategory: ResponseCategory;

      if (existingConversation) {
        conversationId = existingConversation.id;
        partCategory = existingConversation.category;
      } else {
        const res = await fetch("/api/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            ...(description.trim() ? { description: description.trim() } : {}),
            category,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? `Failed to create conversation: ${res.status}`);
        conversationId = body.id;
        partCategory = body.category;
      }

      const startOrder = existingPartsCount + 1;
      const items = selectedUrls.map((url, index) => ({
        title: titleFromFilename(url),
        audioUrl: url,
        conversationId,
        order: startOrder + index,
        category: partCategory,
      }));

      const partsRes = await fetch("/api/responses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const partsBody = await partsRes.json().catch(() => ({}));
      if (!partsRes.ok) throw new Error(partsBody.error ?? `Failed to create parts: ${partsRes.status}`);

      onSaved();
      onClose();
    } catch (err) {
      console.error("Failed to save conversation:", err);
      setErrorMessage(err instanceof Error ? err.message : "Failed to save.");
      setStatus("error");
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="w-[min(90vw,520px)] rounded-lg border border-white/10 bg-surface/95 p-6 text-text backdrop-blur-sm"
      onCancel={onClose}
    >
      <div className="flex max-h-[80vh] flex-col gap-4">
        <h2 className="text-lg font-semibold">
          {existingConversation ? `Add Parts to "${existingConversation.title}"` : "New Conversation"}
        </h2>

        {!isAddParts && (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
                placeholder="e.g. Guest Interview — Dr. Amara Okafor"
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
        )}

        <div className="flex-1 overflow-y-auto">
          <h3 className="mb-2 font-mono text-[10px] tracking-widest text-muted uppercase">
            Select Audio Files {selectedUrls.length > 0 && `(${selectedUrls.length} selected)`}
          </h3>
          <AudioFilePicker selectedUrls={selectedUrls} onChange={setSelectedUrls} />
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
            {status === "saving" ? "Saving…" : isAddParts ? "Add Parts" : "Create Conversation"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
