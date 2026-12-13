"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "@/lib/api-client";

export type PlaceResult = {
  id: number;
  name: string;
  lat: number;
  lng: number;
  type: string;
  category: string;
  boundingBox?: [number, number, number, number];
};

type SearchOptions = {
  lat?: number;
  lng?: number;
  limit?: number;
};

export function useGeocodingSearch(debounceMs = 350) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(
    async (q: string, opts: SearchOptions = {}) => {
      const trimmed = q.trim();
      if (trimmed.length < 2) {
        setResults([]);
        setError("");
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({ q: trimmed });
        if (opts.lat != null) params.set("lat", String(opts.lat));
        if (opts.lng != null) params.set("lng", String(opts.lng));
        if (opts.limit != null) params.set("limit", String(opts.limit));

        const res = await apiClient(
          `/geography/geocode/search?${params.toString()}`,
          { signal: controller.signal } as RequestInit,
        );

        if (!res.ok) {
          throw new Error("Search failed");
        }

        const data: PlaceResult[] = await res.json();
        if (!controller.signal.aborted) {
          setResults(data);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError("Search unavailable");
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [],
  );

  // Debounced update when query changes
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(() => {
      void search(query);
    }, debounceMs);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [query, debounceMs, search]);

  const clear = useCallback(() => {
    setQuery("");
    setResults([]);
    setError("");
  }, []);

  return { query, setQuery, results, loading, error, search, clear };
}