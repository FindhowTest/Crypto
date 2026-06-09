import { useCallback, useEffect, useMemo, useState } from "react";

const KEY = "hunter-ai-watchlist-v1";

function readInitial(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function useWatchlist() {
  const [items, setItems] = useState<string[]>(readInitial);

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(items));
    } catch {
      // ignore storage failures
    }
  }, [items]);

  const set = useMemo(() => new Set(items), [items]);

  const add = useCallback((symbol: string) => {
    setItems((prev) => (prev.includes(symbol) ? prev : [...prev, symbol]));
  }, []);

  const remove = useCallback((symbol: string) => {
    setItems((prev) => prev.filter((x) => x !== symbol));
  }, []);

  const toggle = useCallback((symbol: string) => {
    setItems((prev) => (prev.includes(symbol) ? prev.filter((x) => x !== symbol) : [...prev, symbol]));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  return { items, set, add, remove, toggle, clear };
}

export type WatchlistState = ReturnType<typeof useWatchlist>;
