"use client";

import { useCallback, useEffect } from "react";

/**
 * Re-run `refresh` whenever the page regains focus or becomes visible again.
 *
 * Users often switch tabs and come back to stale dashboard content, then
 * reload the page to "refresh" it. Hooking focus/visibility removes that
 * friction: data is kept current automatically without a full reload.
 *
 * `enabled` lets callers opt out (e.g. while a modal is open).
 */
export function useRefreshOnFocus(refresh: () => void | Promise<void>, enabled = true): void {
  const refreshRef = useCallback(refresh, [refresh]);

  useEffect(() => {
    if (!enabled) return;

    const handleFocus = () => void refreshRef();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void refreshRef();
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshRef, enabled]);
}
