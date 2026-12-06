import { useState, useEffect, useRef } from "react";

interface UseDebouncedFetchProps<T> {
  query: string;
  fetchSuggestions: (query: string) => Promise<T[]>;
  debounceDelay?: number;
}

export function useDebouncedFetch<T>({
  query,
  fetchSuggestions,
  debounceDelay = 500,
}: UseDebouncedFetchProps<T>) {
  const [results, setResults] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Always call the latest fetchSuggestions, even when callers pass an
  // inline function, without restarting the debounce on every render.
  const fetchRef = useRef(fetchSuggestions);
  fetchRef.current = fetchSuggestions;

  useEffect(() => {
    if (!query) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    // Set to true when the query changes or the component unmounts, so a
    // slow response for an older query can't overwrite newer results.
    let cancelled = false;

    const timeout = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchRef.current(query);
        if (!cancelled) setResults(data);
      } catch {
        if (!cancelled) setError("Failed to fetch suggestions");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, debounceDelay);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [query, debounceDelay]);

  return { results, loading, error };
}
