"use client";

import { useEffect } from "react";
import { useCoraStore } from "@/src/store/coraStore";
import { refetchLibrary, getAllResponses, getAllConversations } from "@/src/cora/ResponseRouter";
import type { CoraResponse } from "@/src/types";

/**
 * Fetches GET /api/library once on mount and pushes the result into both
 * ResponseRouter's imperative cache (already done inside refetchLibrary)
 * and the reactive Zustand `library` slice, so components re-render once
 * data loads. Used independently by both /operator and /display — each tab
 * is a separate JS realm with its own ResponseRouter module instance, so
 * both need their own hydration call.
 */
export function useLibraryHydration(): void {
  const setLibrary = useCoraStore((s) => s.setLibrary);
  const setLibraryStatus = useCoraStore((s) => s.setLibraryStatus);

  useEffect(() => {
    let cancelled = false;
    setLibraryStatus("loading");

    refetchLibrary()
      .then(() => {
        if (cancelled) return;
        setLibrary(getAllResponses() as CoraResponse[], getAllConversations());
      })
      .catch((err) => {
        console.error("Library hydration failed, keeping seeded/cached data:", err);
        if (cancelled) return;
        setLibraryStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [setLibrary, setLibraryStatus]);
}
