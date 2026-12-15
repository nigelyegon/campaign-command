"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";

export type GeocodingResult = {
  id: number;
  name: string;
  lat: number;
  lng: number;
  type: string;
  category: string;
  boundingBox?: [number, number, number, number];
};

export function useGeocodingSearch(opts?: {
  minChars?: number;
  debounceMs?: number;
}) {
  const minChars = opts?.minChars ?? 3;
  const debounceMs = opts?.debounceMs ?? 300;

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodingResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const trimmed = query.trim();

    if (trimmed.length < minChars) {
      setResults([]);
      setLoading(false);
      setError("");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");

    const handle = setTimeout(async () => {
      try {
        const res = await apiClient(
          `/geography/geocode/search?q=${encodeURIComponent(trimmed)}&limit=5`,
        );
        if (!res.ok) throw new Error("Search failed.");
        const data = await res.json();
        if (cancelled) return;

        // Backend returns PlaceResult[] directly
        const list: GeocodingResult[] = Array.isArray(data)
          ? data
          : data.results ?? [];
        setResults(list);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Search failed.");
          setResults([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, minChars, debounceMs]);

  return {
    query,
    setQuery,
    results,
    loading,
    error,
  };
}