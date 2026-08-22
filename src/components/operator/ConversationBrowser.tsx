"use client";

import { useState } from "react";
import type { CoraResponse, Conversation, ResponseCategory } from "@/src/types";

interface ConversationBrowserProps {
  responses: readonly CoraResponse[];
  conversations: readonly Conversation[];
  activeResponseId?: string;
  onSelect: (response: CoraResponse) => void;
  onToggleQuickResponse: (response: CoraResponse) => void;
  onAddParts: (conversation: Conversation) => void;
  onEditConversation: (conversation: Conversation) => void;
  onDeleteConversation: (conversation: Conversation) => void;
  onEditResponse: (response: CoraResponse) => void;
  onDeleteResponse: (response: CoraResponse) => void;
  disabled?: boolean;
}

interface ResponseRowProps {
  response: CoraResponse;
  label?: string;
  isActive: boolean;
  onSelect: (response: CoraResponse) => void;
  onToggleQuickResponse: (response: CoraResponse) => void;
  onEditResponse: (response: CoraResponse) => void;
  onDeleteResponse: (response: CoraResponse) => void;
  disabled?: boolean;
}

function ResponseRow({
  response,
  label,
  isActive,
  onSelect,
  onToggleQuickResponse,
  onEditResponse,
  onDeleteResponse,
  disabled,
}: ResponseRowProps) {
  return (
    <div className="flex items-center gap-1 rounded transition-colors hover:bg-white/5">
      <button
        onClick={() => onSelect(response)}
        disabled={disabled}
        className="flex flex-1 items-center justify-between px-2 py-1.5 text-left text-xs disabled:cursor-not-allowed disabled:opacity-30"
        style={{ color: isActive ? "var(--color-primary)" : "var(--color-text)" }}
      >
        <span>{label ?? response.title}</span>
        <span className="flex gap-1.5">
          {response.instant && <span className="font-mono text-[9px] text-secondary uppercase">instant</span>}
          {response.confirmBeforePlay && (
            <span className="font-mono text-[9px] text-muted uppercase">confirm</span>
          )}
        </span>
      </button>
      <button
        onClick={() => onToggleQuickResponse(response)}
        aria-pressed={response.isQuickResponse ?? false}
        title={response.isQuickResponse ? "Remove from Quick Responses" : "Add to Quick Response"}
        className="shrink-0 px-2 py-1.5 text-xs"
        style={{ color: response.isQuickResponse ? "var(--color-primary)" : "var(--color-muted)" }}
      >
        {response.isQuickResponse ? "★" : "☆"}
      </button>
      <button
        onClick={() => onEditResponse(response)}
        title="Rename"
        className="shrink-0 px-2 py-1.5 text-xs"
        style={{ color: "var(--color-muted)" }}
      >
        ✎
      </button>
      <button
        onClick={() => onDeleteResponse(response)}
        title="Delete"
        className="shrink-0 px-2 py-1.5 text-xs"
        style={{ color: "var(--color-muted)" }}
      >
        ×
      </button>
    </div>
  );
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
 * Search-first replacement for AudioLibrary (plan.md Phase 2 Task 6):
 * conversations are the primary browsing unit — each is a collapsible group
 * of its ordered parts — with standalone responses (not part of any
 * conversation) kept in their own category-grouped section below, same
 * shape as the old library. Searching matches conversation title/description
 * or any response title, and auto-expands whatever it matches.
 */
export function ConversationBrowser({
  responses,
  conversations,
  activeResponseId,
  onSelect,
  onToggleQuickResponse,
  onAddParts,
  onEditConversation,
  onDeleteConversation,
  onEditResponse,
  onDeleteResponse,
  disabled,
}: ConversationBrowserProps) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  function toggleExpanded(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const q = query.trim().toLowerCase();
  const matches = (text: string) => q === "" || text.toLowerCase().includes(q);

  const partsByConversation = new Map<string, CoraResponse[]>();
  for (const response of responses) {
    if (!response.conversationId) continue;
    const list = partsByConversation.get(response.conversationId) ?? [];
    list.push(response);
    partsByConversation.set(response.conversationId, list);
  }
  for (const parts of partsByConversation.values()) {
    parts.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  const conversationEntries = conversations
    .map((conversation) => {
      const parts = partsByConversation.get(conversation.id) ?? [];
      const conversationMatches = matches(conversation.title) || (conversation.description ? matches(conversation.description) : false);
      const matchingParts = conversationMatches ? parts : parts.filter((p) => matches(p.title));
      const isSearching = q !== "";
      const visible = !isSearching || conversationMatches || matchingParts.length > 0;
      return { conversation, parts, partsToShow: isSearching ? matchingParts : parts, autoExpand: isSearching && visible, visible };
    })
    .filter((entry) => entry.visible);

  const standaloneResponses = responses.filter((r) => !r.conversationId);
  const filteredStandalone = standaloneResponses.filter((r) => matches(r.title));
  const standaloneGroups = Array.from(groupByCategory(filteredStandalone).entries());

  const noResults = q !== "" && conversationEntries.length === 0 && filteredStandalone.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search conversations and responses…"
        className="w-full rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-text placeholder:text-muted focus:border-primary focus:outline-none"
      />

      {noResults && <p className="text-xs text-muted">No matches for &quot;{query}&quot;.</p>}

      {conversationEntries.length > 0 && (
        <div>
          <h3 className="mb-1.5 font-mono text-[10px] tracking-widest text-muted uppercase">Conversations</h3>
          <div className="flex flex-col gap-1">
            {conversationEntries.map(({ conversation, parts, partsToShow, autoExpand }) => {
              const isExpanded = autoExpand || expanded.has(conversation.id);
              return (
                <div key={conversation.id} className="rounded border border-white/5">
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(conversation.id)}
                      className="flex flex-1 items-center gap-2 px-2 py-1.5 text-left text-xs"
                    >
                      <span style={{ color: "var(--color-muted)" }}>{isExpanded ? "▾" : "▸"}</span>
                      <span>{conversation.title}</span>
                      <span className="font-mono text-[9px] text-muted uppercase">{conversation.category}</span>
                    </button>
                    <span className="font-mono text-[9px] text-muted">
                      {parts.length} part{parts.length === 1 ? "" : "s"}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAddParts(conversation)}
                      className="px-2 py-1.5 font-mono text-[9px] uppercase"
                      style={{ color: "var(--color-primary)" }}
                    >
                      + Add
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditConversation(conversation)}
                      title="Edit conversation"
                      className="px-2 py-1.5 text-xs"
                      style={{ color: "var(--color-muted)" }}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conversation)}
                      title="Delete conversation"
                      className="px-2 py-1.5 text-xs"
                      style={{ color: "var(--color-muted)" }}
                    >
                      ×
                    </button>
                  </div>
                  {isExpanded && (
                    <div className="flex flex-col gap-0.5 border-t border-white/5 px-1 py-1">
                      {partsToShow.map((part, index) => (
                        <ResponseRow
                          key={part.id}
                          response={part}
                          label={`${part.order ?? index + 1}. ${part.title}`}
                          isActive={part.id === activeResponseId}
                          onSelect={onSelect}
                          onToggleQuickResponse={onToggleQuickResponse}
                          onEditResponse={onEditResponse}
                          onDeleteResponse={onDeleteResponse}
                          disabled={disabled}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {standaloneGroups.length > 0 && (
        <div>
          <h3 className="mb-1.5 font-mono text-[10px] tracking-widest text-muted uppercase">Standalone Responses</h3>
          <div className="flex flex-col gap-3">
            {standaloneGroups.map(([category, items]) => (
              <div key={category}>
                <h4 className="mb-1 font-mono text-[10px] tracking-widest text-muted uppercase">{category}</h4>
                <div className="flex flex-col gap-1">
                  {items.map((response) => (
                    <ResponseRow
                      key={response.id}
                      response={response}
                      isActive={response.id === activeResponseId}
                      onSelect={onSelect}
                      onToggleQuickResponse={onToggleQuickResponse}
                      onEditResponse={onEditResponse}
                      onDeleteResponse={onDeleteResponse}
                      disabled={disabled}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
