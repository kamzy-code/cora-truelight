"use client";

import type { CoraResponse } from "@/src/types";

interface QuickResponsesProps {
  responses: readonly CoraResponse[];
  activeResponseId?: string;
  onSelect: (response: CoraResponse) => void;
  disabled?: boolean;
}

/**
 * One-click grid for the response library (plan.md §15-16). Data-driven —
 * every response flagged isQuickResponse gets a button, nothing
 * conference-specific is hardcoded here.
 */
export function QuickResponses({ responses, activeResponseId, onSelect, disabled }: QuickResponsesProps) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {responses.map((response) => {
        const isActive = response.id === activeResponseId;
        return (
          <button
            key={response.id}
            onClick={() => onSelect(response)}
            disabled={disabled}
            className="rounded-md border px-3 py-3 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-30"
            style={{
              borderColor: isActive ? "var(--color-primary)" : "rgba(255,255,255,0.1)",
              background: isActive ? "rgba(var(--color-primary-rgb), 0.12)" : "rgba(255,255,255,0.03)",
            }}
          >
            {response.title}
          </button>
        );
      })}
    </div>
  );
}
