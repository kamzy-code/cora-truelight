"use client";

import type { CoraResponse, ResponseCategory } from "@/src/types";

interface AudioLibraryProps {
  responses: readonly CoraResponse[];
  activeResponseId?: string;
  onSelect: (response: CoraResponse) => void;
  disabled?: boolean;
}

function groupByCategory(responses: readonly CoraResponse[]): Map<ResponseCategory, CoraResponse[]> {
  const groups = new Map<ResponseCategory, CoraResponse[]>();
  for (const response of responses) {
    const list = groups.get(response.category) ?? [];
    list.push(response);
    groups.set(response.category, list);
  }
  return groups;
}

/**
 * Full categorized catalog, for browsing beyond the curated quick-response
 * grid (plan.md §15). Redundant with QuickResponses while the library is
 * small, but scales once more content is added.
 */
export function AudioLibrary({ responses, activeResponseId, onSelect, disabled }: AudioLibraryProps) {
  const groups = groupByCategory(responses);

  return (
    <div className="flex flex-col gap-4">
      {Array.from(groups.entries()).map(([category, items]) => (
        <div key={category}>
          <h3 className="mb-1.5 font-mono text-[10px] tracking-widest text-muted uppercase">{category}</h3>
          <div className="flex flex-col gap-1">
            {items.map((response) => {
              const isActive = response.id === activeResponseId;
              return (
                <button
                  key={response.id}
                  onClick={() => onSelect(response)}
                  disabled={disabled}
                  className="flex items-center justify-between rounded px-2 py-1.5 text-left text-xs transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                  style={{ color: isActive ? "var(--color-primary)" : "var(--color-text)" }}
                >
                  <span>{response.title}</span>
                  <span className="flex gap-1.5">
                    {response.instant && (
                      <span className="font-mono text-[9px] text-secondary uppercase">instant</span>
                    )}
                    {response.confirmBeforePlay && (
                      <span className="font-mono text-[9px] text-muted uppercase">confirm</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
