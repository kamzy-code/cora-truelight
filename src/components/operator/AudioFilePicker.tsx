"use client";

import { useEffect, useState } from "react";

interface AudioFileEntry {
  name: string;
  url: string;
  sizeBytes: number;
}

interface AudioFolder {
  name: string;
  files: AudioFileEntry[];
}

interface AudioFilePickerProps {
  selectedUrls: readonly string[];
  onChange: (urls: string[]) => void;
}

/**
 * Lists public/audio/** (via GET /api/audio-files) and lets the operator
 * multi-select files to attach as new responses/conversation parts — no
 * upload, since the files are already sitting in public/audio and a browser
 * can never reveal a real filesystem path anyway. Purely a selection UI:
 * the caller (a future create/extend-conversation dialog) owns what happens
 * with the chosen URLs.
 */
export function AudioFilePicker({ selectedUrls, onChange }: AudioFilePickerProps) {
  const [folders, setFolders] = useState<AudioFolder[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/audio-files")
      .then((res) => {
        if (!res.ok) throw new Error(`GET /api/audio-files failed: ${res.status}`);
        return res.json();
      })
      .then((data: { folders: AudioFolder[] }) => {
        if (cancelled) return;
        setFolders(data.folders);
        setStatus("ready");
      })
      .catch((err) => {
        console.error("Failed to load audio files:", err);
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedSet = new Set(selectedUrls);

  function toggleFile(url: string) {
    if (selectedSet.has(url)) onChange(selectedUrls.filter((u) => u !== url));
    else onChange([...selectedUrls, url]);
  }

  function toggleFolder(folder: AudioFolder) {
    const folderUrls = folder.files.map((f) => f.url);
    const allSelected = folderUrls.every((u) => selectedSet.has(u));
    if (allSelected) {
      onChange(selectedUrls.filter((u) => !folderUrls.includes(u)));
    } else {
      onChange(Array.from(new Set([...selectedUrls, ...folderUrls])));
    }
  }

  if (status === "loading") {
    return <p className="text-xs text-muted">Loading audio files…</p>;
  }
  if (status === "error") {
    return (
      <p className="text-xs" style={{ color: "var(--color-error)" }}>
        Failed to load files from public/audio.
      </p>
    );
  }
  if (folders.length === 0) {
    return <p className="text-xs text-muted">No audio files found in public/audio.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {folders.map((folder) => {
        const folderUrls = folder.files.map((f) => f.url);
        const allSelected = folderUrls.length > 0 && folderUrls.every((u) => selectedSet.has(u));
        return (
          <div key={folder.name}>
            <div className="mb-1 flex items-center justify-between">
              <h4 className="font-mono text-[10px] tracking-widest text-muted uppercase">{folder.name}</h4>
              <button
                type="button"
                onClick={() => toggleFolder(folder)}
                className="font-mono text-[9px] uppercase"
                style={{ color: "var(--color-primary)" }}
              >
                {allSelected ? "Deselect all" : "Select all"}
              </button>
            </div>
            <div className="flex flex-col gap-0.5">
              {folder.files.map((file) => {
                const checked = selectedSet.has(file.url);
                return (
                  <label
                    key={file.url}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-white/5"
                  >
                    <input type="checkbox" checked={checked} onChange={() => toggleFile(file.url)} />
                    <span className="flex-1">{file.name}</span>
                    <span className="font-mono text-[9px] text-muted">{(file.sizeBytes / 1024).toFixed(0)} KB</span>
                  </label>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
